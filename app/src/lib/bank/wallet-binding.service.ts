import 'server-only';

import { z } from 'zod';
import type { ChainKey } from '@bidv/shared';
import { getLedger, normalizeEvmAddress } from '@/lib/ledger';
import { getKycProvider } from '@/lib/providers/kyc';
import { assertCan, type Role } from '@/lib/rbac';
import { currentActorId, currentRole } from '@/lib/rbac/session';
import { getBankSigner } from '@/lib/signer';
import { getStore, getWalletBindingStore, UniqueConstraintError, type WalletBindingRecord } from '@/lib/store';
import { findCustomerProfile, listCustomerProfiles } from './account-profile.service';
import { authorize, toResult } from './authorize';
import { err, ok, type Result } from './result';
import { chainSchema } from './schemas';
import { isPublicSampleWallet, usesSampleWallets } from './wallet-owner';

const bindWalletSchema = z.object({
  chain: chainSchema,
  actorId: z.string().trim().max(40),
  wallet: z.string().trim().max(80),
});

const listWalletBindingsSchema = z.object({ chain: chainSchema });

export const WALLET_BINDING_LIST_LIMIT = 200;

const TAKEN_MESSAGE = 'Ví đã được định danh cho hồ sơ khác.';
const PUBLIC_SAMPLE_MESSAGE = 'Ví mẫu công khai của Hardhat không định danh được trên chain thật.';

export interface WalletBindingView {
  wallet: string;
  actorId: string;
  profileName: string;
  role: Role;
  boundBy: string;
  boundAt: string;
}

export interface CustomerProfileOption {
  actorId: string;
  fullName: string;
  role: Role;
}

export interface BindWalletView {
  binding: WalletBindingView;
  txHash: string | null;
  created: boolean;
}

export interface WalletBindingListView {
  rows: WalletBindingView[];
  truncated: boolean;
  profiles: CustomerProfileOption[];
}

function toView(record: WalletBindingRecord): WalletBindingView {
  const profile = findCustomerProfile(record.actorId);
  return {
    wallet: record.wallet,
    actorId: record.actorId,
    profileName: profile?.fullName ?? record.actorId,
    role: profile?.role ?? 'INVESTOR',
    boundBy: record.boundBy,
    boundAt: record.boundAt,
  };
}

async function ownedByOtherProfile(chain: ChainKey, wallet: string, actorId: string): Promise<boolean> {
  const binding = await getWalletBindingStore().findByWallet(chain, wallet);
  if (binding) return binding.actorId !== actorId;
  if (!usesSampleWallets(chain)) return false;
  const key = wallet.toLowerCase();
  return listCustomerProfiles().some((profile) => profile.actorId !== actorId && profile.wallet.toLowerCase() === key);
}

export async function bindProfileWallet(input: unknown): Promise<Result<BindWalletView>> {
  const parsed = bindWalletSchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  const { chain, actorId } = parsed.data;

  let role: Role;
  try {
    role = await authorize('investor:whitelist', parsed.data.wallet, chain, (r, action) => {
      assertCan(r, action);
      assertCan(r, 'kyc:approve');
    });
  } catch (error) {
    return toResult(error);
  }

  let wallet: string;
  try {
    wallet = normalizeEvmAddress(parsed.data.wallet);
  } catch (error) {
    return toResult(error);
  }

  const boundBy = await currentActorId(role);
  const audit = (outcome: 'SUCCESS' | 'FAILURE', detail: string) =>
    getStore().appendAudit({
      actorRole: role,
      action: 'profile:wallet:bind',
      target: wallet,
      outcome,
      detail: `hồ sơ ${actorId}, ví ${wallet}, chain ${chain}: ${detail}`,
      chain,
    });
  const fail = async (code: 'VALIDATION' | 'PROVIDER' | 'LEDGER', message: string, field?: 'actorId' | 'wallet') => {
    await audit('FAILURE', message);
    return err<BindWalletView>(code, message, field ? { [field]: [message] } : undefined);
  };

  const profile = findCustomerProfile(actorId);
  if (!profile) return fail('VALIDATION', `Không có hồ sơ khách hàng ${actorId}.`, 'actorId');
  if (!usesSampleWallets(chain) && isPublicSampleWallet(wallet)) {
    return fail('VALIDATION', PUBLIC_SAMPLE_MESSAGE, 'wallet');
  }

  try {
    if (await ownedByOtherProfile(chain, wallet, actorId)) return await fail('VALIDATION', TAKEN_MESSAGE, 'wallet');

    const kyc = await getKycProvider().verify({ wallet, fullName: profile.fullName });
    if (!kyc.approved) return await fail('PROVIDER', `KYC từ chối: ${kyc.reason ?? 'không rõ lý do'}`);

    const ledger = getLedger(chain);
    let txHash: string | null = null;
    if (!(await ledger.isWhitelisted(wallet))) {
      const pending = await ledger.whitelist(wallet);
      txHash = pending.txHash;
      const receipt = await ledger.waitReceipt(pending.txHash);
      const store = getStore();
      await store.saveTxn({
        chain,
        operation: 'whitelist',
        txHash: receipt.txHash,
        status: receipt.status,
        fromWallet: null,
        toWallet: wallet,
        amount: null,
        reason: receipt.reason ?? null,
        actorRole: role,
        actorAddress: await getBankSigner(chain).getAddress(),
      });
      await store.appendAudit({
        actorRole: role,
        action: 'investor:whitelist',
        target: wallet,
        outcome: receipt.status === 'CONFIRMED' ? 'SUCCESS' : 'FAILURE',
        detail: `KYC ${kyc.reference} (${kyc.provider}); tx ${receipt.txHash} ${receipt.status}`,
        chain,
      });
      if (receipt.status !== 'CONFIRMED') {
        return await fail(
          'LEDGER',
          receipt.status === 'PENDING'
            ? `Giao dịch định danh ${receipt.txHash} chưa có biên nhận; chưa gắn ví. Thử lại sau khi giao dịch có kết cục.`
            : `Giao dịch định danh ${receipt.txHash} thất bại${receipt.reason ? `: ${receipt.reason}` : ''}; chưa gắn ví.`,
        );
      }
    }

    let record: WalletBindingRecord;
    let created: boolean;
    try {
      ({ record, created } = await getWalletBindingStore().bind({ chain, wallet, actorId, boundBy }));
    } catch (error) {
      if (error instanceof UniqueConstraintError) return await fail('VALIDATION', TAKEN_MESSAGE, 'wallet');
      throw error;
    }
    await audit(
      'SUCCESS',
      `${created ? 'đã gắn' : 'đã gắn từ trước'}; ${txHash ? `whitelist tx ${txHash}` : 'ví đã whitelist từ trước, không gửi giao dịch'}.`,
    );
    return ok({ binding: toView(record), txHash, created });
  } catch (error) {
    const result = toResult<BindWalletView>(error);
    await audit('FAILURE', result.ok ? 'Lỗi không xác định.' : result.error);
    return result;
  }
}

export async function listWalletBindings(input: unknown): Promise<Result<WalletBindingListView>> {
  const parsed = listWalletBindingsSchema.safeParse(input);
  if (!parsed.success) return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  try {
    assertCan(await currentRole(), 'investor:whitelist');
    const records = await getWalletBindingStore().list(parsed.data.chain, WALLET_BINDING_LIST_LIMIT);
    return ok({
      rows: records.map(toView),
      truncated: records.length >= WALLET_BINDING_LIST_LIMIT,
      profiles: listCustomerProfiles().map((profile) => ({
        actorId: profile.actorId,
        fullName: profile.fullName,
        role: profile.role,
      })),
    });
  } catch (error) {
    return toResult(error);
  }
}
