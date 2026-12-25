import 'server-only';

import type { ChainKey, TxStatus } from '@bidv/shared';
import { getLedger, receiptTimeoutFor } from '@/lib/ledger';
import { getKycProvider } from '@/lib/providers/kyc';
import { assertCanMintDemoToken } from '@/lib/rbac/demo-payment';
import { getBankSigner } from '@/lib/signer';
import { getStore } from '@/lib/store';
import { authorize, toResult } from './authorize';
import { assertSessionWallet, holdsOwnWallet } from './wallet-owner';
import { err, ok, type Result } from './result';
import {
  balanceQuerySchema,
  mintSchema,
  onboardInvestorSchema,
  txnQuerySchema,
} from './schemas';

export interface TxnView {
  id: string;
  chain: ChainKey;
  operation: string;
  txHash: string;
  status: TxStatus;
  fromWallet: string | null;
  toWallet: string | null;
  amount: string | null;
  reason: string | null;
  actorRole: string;
  createdAt: string;
}

export interface OnboardResult {
  wallet: string;
  kycReference: string;
  kycProvider: string;
  whitelisted: boolean;
  txHash: string;
  status: TxStatus;
}

export interface MintResult {
  wallet: string;
  amount: string;
  txHash: string;
  status: TxStatus;
  balanceAfter: string;
  chain: ChainKey;
}

export interface TokenOverview {
  name: string;
  symbol: string;
  decimals: number;
  totalSupply: string;
  chain: ChainKey;
  bankAddress: string | null;
}

export async function onboardInvestor(input: unknown): Promise<Result<OnboardResult>> {
  const parsed = onboardInvestorSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, wallet, fullName, nationalId } = parsed.data;

  try {
    const role = await authorize('kyc:approve', wallet, chain);
    await authorize('investor:whitelist', wallet, chain);

    const kyc = await getKycProvider().verify({ wallet, fullName, nationalId });
    if (!kyc.approved) {
      return err('PROVIDER', `KYC từ chối: ${kyc.reason ?? 'không rõ lý do'}`);
    }

    const ledger = getLedger(chain);
    const signer = getBankSigner(chain);

    const pending = await ledger.whitelist(wallet);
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
      actorAddress: await signer.getAddress(),
    });
    await store.appendAudit({
      actorRole: role,
      action: 'investor:whitelist',
      target: wallet,
      outcome: receipt.status === 'CONFIRMED' ? 'SUCCESS' : 'FAILURE',
      detail: `KYC ${kyc.reference} (${kyc.provider}); tx ${receipt.txHash} ${receipt.status}`,
      chain,
    });

    return ok({
      wallet,
      kycReference: kyc.reference,
      kycProvider: kyc.provider,
      whitelisted: await ledger.isWhitelisted(wallet),
      txHash: receipt.txHash,
      status: receipt.status,
    });
  } catch (error) {
    return toResult(error);
  }
}

export async function mintToInvestorDirect(input: unknown): Promise<Result<MintResult>> {
  const parsed = mintSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, wallet, amount } = parsed.data;

  try {
    const role = await authorize('demo:mint-token', wallet, chain, assertCanMintDemoToken);
    const store = getStore();

    if (chain !== 'mock') {
      const message =
        'Đường dữ liệu thử chỉ chạy trên mock; phát hành chính thức qua luồng lập duyệt.';
      await store.appendAudit({
        actorRole: role,
        action: 'token:mint',
        target: wallet,
        outcome: 'FAILURE',
        detail: `${message} Không gửi giao dịch lên chain.`,
        chain,
      });
      return err('VALIDATION', message);
    }

    const ledger = getLedger(chain);
    const signer = getBankSigner(chain);

    if (!(await ledger.isWhitelisted(wallet))) {
      await store.appendAudit({
        actorRole: role,
        action: 'token:mint',
        target: wallet,
        outcome: 'FAILURE',
        detail: 'Bị chặn: ví chưa whitelist (không gửi tx).',
        chain,
      });
      return err(
        'NOT_WHITELISTED',
        `Ví ${wallet} chưa được whitelist. Chạy bước KYC/whitelist trước khi phát hành.`,
      );
    }

    const pending = await ledger.mint(wallet, amount);

    const saved = await store.saveTxn({
      chain,
      operation: 'mint',
      txHash: pending.txHash,
      status: pending.status,
      fromWallet: null,
      toWallet: wallet,
      amount: amount.toString(),
      reason: null,
      actorRole: role,
      actorAddress: await signer.getAddress(),
    });

    const receipt = await ledger.waitReceipt(pending.txHash, receiptTimeoutFor(chain));
    await store.updateTxnStatus(saved.id, receipt.status, receipt.reason);
    await store.appendAudit({
      actorRole: role,
      action: 'token:mint',
      target: wallet,
      outcome: receipt.status === 'CONFIRMED' ? 'SUCCESS' : 'FAILURE',
      detail: `mint ${amount} WPT; tx ${receipt.txHash} ${receipt.status}`,
      chain,
    });

    if (receipt.status === 'FAILED') {
      return err('LEDGER', receipt.reason ?? 'Giao dịch mint thất bại on-chain.');
    }

    return ok({
      wallet,
      amount: amount.toString(),
      txHash: receipt.txHash,
      status: receipt.status,
      balanceAfter: (await ledger.balanceOf(wallet)).toString(),
      chain,
    });
  } catch (error) {
    return toResult(error);
  }
}

export async function readBalance(input: unknown): Promise<
  Result<{ wallet: string; balance: string; whitelisted: boolean; frozen: boolean; chain: ChainKey }>
> {
  const parsed = balanceQuerySchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, wallet } = parsed.data;

  try {
    const role = await authorize('balance:read', wallet, chain);
    await assertSessionWallet({ role, chain, wallet, audit: { action: 'balance:read' } });
    const ledger = getLedger(chain);
    const [balance, whitelisted, frozen] = await Promise.all([
      ledger.balanceOf(wallet),
      ledger.isWhitelisted(wallet),
      ledger.isFrozen(wallet),
    ]);
    return ok({ wallet, balance: balance.toString(), whitelisted, frozen, chain });
  } catch (error) {
    return toResult(error);
  }
}

export async function listTransactions(input: unknown): Promise<Result<TxnView[]>> {
  const parsed = txnQuerySchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }

  try {
    const role = await authorize('txn:read', null, parsed.data.chain ?? null);
    if (holdsOwnWallet(role)) {
      const { chain, wallet } = parsed.data;
      if (!chain || !wallet) {
        return err('VALIDATION', 'Thiếu chain hoặc ví. Vai này chỉ xem được giao dịch của một ví trên một chain.', {
          ...(chain ? {} : { chain: ['Bắt buộc với vai khách hàng.'] }),
          ...(wallet ? {} : { wallet: ['Bắt buộc với vai khách hàng.'] }),
        });
      }
      await assertSessionWallet({ role, chain, wallet, audit: { action: 'txn:read' } });
    }
    const rows = await getStore().listTxns(parsed.data);
    return ok(
      rows.map((row) => ({
        id: row.id,
        chain: row.chain,
        operation: row.operation,
        txHash: row.txHash,
        status: row.status,
        fromWallet: row.fromWallet,
        toWallet: row.toWallet,
        amount: row.amount,
        reason: row.reason,
        actorRole: row.actorRole,
        createdAt: row.createdAt,
      })),
    );
  } catch (error) {
    return toResult(error);
  }
}

export async function tokenOverview(chain: ChainKey): Promise<Result<TokenOverview>> {
  try {
    await authorize('balance:read', null, chain);
    const info = await getLedger(chain).tokenInfo();
    let bankAddress: string | null = null;
    try {
      bankAddress = await getBankSigner(chain).getAddress();
    } catch {
    }
    return ok({
      name: info.name,
      symbol: info.symbol,
      decimals: info.decimals,
      totalSupply: info.totalSupply.toString(),
      chain,
      bankAddress,
    });
  } catch (error) {
    return toResult(error);
  }
}
