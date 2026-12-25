import 'server-only';

import { z } from 'zod';
import type { ChainKey, TxStatus } from '@bidv/shared';
import { DEMO_PAYMENT_QUICK_AMOUNTS } from '@/lib/config/issue-terms';
import { formatAmount } from '@/lib/format';
import { getLedger, receiptTimeoutFor } from '@/lib/ledger';
import { assertCanMintDemoPayment } from '@/lib/rbac/demo-payment';
import { currentActorId, currentRole } from '@/lib/rbac/session';
import { getStore } from '@/lib/store';
import { readDemoPaymentMintMax } from '@/lib/store/config-values';
import { authorize, toResult } from './authorize';
import { signerAddressOrNull } from './issuance.service';
import type { TxnView } from './mint.service';
import { err, ok, type Result } from './result';
import { chainSchema, mintSchema } from './schemas';

export const DEMO_PAYMENT_OPERATION = 'payment-mint';

export interface DemoPaymentResult {
  wallet: string;
  amount: string;
  txHash: string;
  status: TxStatus;
  balanceAfter: string;
  chain: ChainKey;
}

export interface DemoPaymentContext {
  chain: ChainKey;
  maxAmount: string;
  spvWallet: string | null;
  quickAmounts: Array<{ label: string; amount: string }>;
  history: TxnView[];
}

async function readSpvWallet(chain: ChainKey): Promise<string | null> {
  try {
    return await getLedger(chain).spvWallet();
  } catch {
    return null;
  }
}

const sameWallet = (a: string, b: string | null) => b !== null && a.toLowerCase() === b.toLowerCase();

export async function mintDemoPayment(input: unknown): Promise<Result<DemoPaymentResult>> {
  const parsed = mintSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, wallet, amount } = parsed.data;

  try {
    const role = await authorize('demo:mint-payment', wallet, chain, assertCanMintDemoPayment);
    const actor = await currentActorId(role);
    const ledger = getLedger(chain);
    const store = getStore();
    const what = `${actor} (${role}) nạp ${amount} VNDB vào ví ${wallet}`;

    const blocked = async (code: 'PAYMENT_MINT_LIMIT' | 'NOT_WHITELISTED', reason: string) => {
      await store.appendAudit({
        actorRole: role,
        action: 'demo:mint-payment',
        target: wallet,
        outcome: 'FAILURE',
        detail: `Bị chặn (không gửi tx): ${what}. ${reason}`,
        chain,
      });
      return err<DemoPaymentResult>(code, reason);
    };

    const max = await readDemoPaymentMintMax();
    if (amount > max) {
      return blocked('PAYMENT_MINT_LIMIT', `Số tiền vượt trần một lần nạp ${formatAmount(max)} VNDB (cấu hình).`);
    }

    if (!(await ledger.isWhitelisted(wallet)) && !sameWallet(wallet, await readSpvWallet(chain))) {
      return blocked(
        'NOT_WHITELISTED',
        `Ví ${wallet} không có trong danh sách nhà đầu tư (chưa KYC/whitelist) và không phải ví người bán.`,
      );
    }

    const pending = await ledger.mintPayment(wallet, amount);
    const saved = await store.saveTxn({
      chain,
      operation: DEMO_PAYMENT_OPERATION,
      txHash: pending.txHash,
      status: pending.status,
      fromWallet: null,
      toWallet: wallet,
      amount: amount.toString(),
      reason: null,
      actorRole: role,
      actorAddress: await signerAddressOrNull(chain),
    });

    const receipt = await ledger.waitReceipt(pending.txHash, receiptTimeoutFor(chain));
    await store.updateTxnStatus(saved.id, receipt.status, receipt.reason);
    await store.appendAudit({
      actorRole: role,
      action: 'demo:mint-payment',
      target: wallet,
      outcome: receipt.status === 'CONFIRMED' ? 'SUCCESS' : 'FAILURE',
      detail: `${what}; tx ${receipt.txHash} ${receipt.status}`,
      chain,
    });

    if (receipt.status === 'FAILED') {
      return err('LEDGER', receipt.reason ?? 'Giao dịch nạp VNDB thất bại trên chuỗi.');
    }

    return ok({
      wallet,
      amount: amount.toString(),
      txHash: receipt.txHash,
      status: receipt.status,
      balanceAfter: (await ledger.paymentBalanceOf(wallet)).toString(),
      chain,
    });
  } catch (error) {
    return toResult(error);
  }
}

const contextSchema = z.object({ chain: chainSchema });

export async function demoPaymentContext(input: unknown): Promise<Result<DemoPaymentContext>> {
  const parsed = contextSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain } = parsed.data;

  try {
    assertCanMintDemoPayment(await currentRole());
    const [max, spvWallet, recent] = await Promise.all([
      readDemoPaymentMintMax(),
      readSpvWallet(chain),
      getStore().listTxns({ chain, limit: 200 }),
    ]);

    return ok({
      chain,
      maxAmount: max.toString(),
      spvWallet,
      quickAmounts: DEMO_PAYMENT_QUICK_AMOUNTS.filter((q) => BigInt(q.amountVnd) <= max).map((q) => ({
        label: q.label,
        amount: String(q.amountVnd),
      })),
      history: recent
        .filter((row) => row.operation === DEMO_PAYMENT_OPERATION)
        .map((row) => ({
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
    });
  } catch (error) {
    return toResult(error);
  }
}
