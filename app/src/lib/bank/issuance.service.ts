import 'server-only';

import { readStep } from '@/lib/diagnostics/read-trace';

import { vaultAddressFor, type ChainKey, type TxResult, type TxStatus } from '@bidv/shared';
import { serverEnv } from '@/lib/config/env';
import { getFireblocksClient } from '@/lib/custody/fireblocks-client';
import { submitViaFireblocks } from '@/lib/custody/fireblocks-execution';
import { getLedger, receiptTimeoutFor, type CustodyCallOperation } from '@/lib/ledger';
import type { Role } from '@/lib/rbac';
import { getBankSigner } from '@/lib/signer';
import {
  getProjectStore,
  getStore,
  getTokenRequestStore,
  type ProjectRecord,
  type TokenRequestCustodyContext,
  type TokenRequestRecord,
  type TxnRecord,
} from '@/lib/store';
import { assertCanMintDemoToken } from '@/lib/rbac/demo-payment';
import { authorize, toResult } from './authorize';
import { err, ok, type Result } from './result';
import { issueInitialSupplySchema } from './schemas';

export async function signerAddressOrNull(chain: ChainKey): Promise<string | null> {
  try {
    return await getBankSigner(chain).getAddress();
  } catch {
    return null;
  }
}

export function vaultMintTargetError(chain: ChainKey, wallet: string): string | null {
  const vault = vaultAddressFor(chain);
  if (!vault || vault.toLowerCase() === wallet.toLowerCase()) return null;
  return `Chain "${chain}" đã triển khai vault thanh toán SPV; ví nhận Mint đầu phải là vault (${vault}), không phải ${wallet}.`;
}

export interface SubmitTxnInput {
  chain: ChainKey;
  pending: TxResult;
  operation: string;
  fromWallet: string | null;
  toWallet: string | null;
  amount: bigint | null;
  role: Role;
  onSubmitted?: (txHash: string) => Promise<void>;
  actorAddress?: string;
}

export async function submitTxn(input: SubmitTxnInput): Promise<TxnRecord> {
  const { chain, pending } = input;
  const store = getStore();
  const saved = await store.saveTxn({
    chain,
    operation: input.operation,
    txHash: pending.txHash,
    status: 'PENDING',
    fromWallet: input.fromWallet,
    toWallet: input.toWallet,
    amount: input.amount?.toString() ?? null,
    reason: null,
    actorRole: input.role,
    actorAddress: input.actorAddress ?? (await signerAddressOrNull(chain)),
  });
  await input.onSubmitted?.(pending.txHash);
  return saved;
}

export async function trackTxn(input: Omit<SubmitTxnInput, 'amount'> & { amount: bigint }): Promise<TxResult> {
  const { chain, pending } = input;
  const store = getStore();

  const saved = await submitTxn(input);

  const receipt = await getLedger(chain).waitReceipt(pending.txHash, receiptTimeoutFor(chain));
  await store.updateTxnStatus(saved.id, receipt.status, receipt.reason);
  return receipt;
}

export async function remainingIssuanceCap(
  chain: ChainKey,
  project: ProjectRecord,
): Promise<{ cap: bigint; supply: bigint; remaining: bigint }> {
  const cap = BigInt(project.totalSupply);
  const { totalSupply: supply } = await readStep('rpc.tokenInfo', () => getLedger(chain).tokenInfo());
  return { cap, supply, remaining: supply >= cap ? 0n : cap - supply };
}

export interface SupplyMetrics {
  cap: string;
  remaining: string;
  totalSupply: string;
  undistributed: string;
  circulating: string;
}

export async function readSupplyMetrics(
  chain: ChainKey, project: ProjectRecord, spvRead?: Promise<string | null>,
): Promise<SupplyMetrics> {
  const ledger = getLedger(chain);
  const [{ cap, supply, remaining }, spv] = await Promise.all([
    remainingIssuanceCap(chain, project),
    spvRead ?? readStep('rpc.spv', () => ledger.spvWallet()),
  ]);
  const undistributed = spv ? await readStep('rpc.balance', () => ledger.balanceOf(spv)) : 0n;
  return {
    cap: cap.toString(),
    remaining: remaining.toString(),
    totalSupply: supply.toString(),
    undistributed: undistributed.toString(),
    circulating: (supply - undistributed).toString(),
  };
}

export interface IssueInitialSupplyView {
  chain: ChainKey;
  tokenSymbol: string;
  spvWallet: string;
  amount: string;
  txHash: string;
  status: TxStatus;
  totalSupplyOnChain: string;
  remainingCap: string;
  issuedAt: string;
}

export type CustodyRoute =
  | { kind: 'SERVER'; onSubmitted?: (txHash: string) => Promise<void> }
  | {
      kind: 'FIREBLOCKS';
      requestId: string;
      context: TokenRequestCustodyContext;
      note: string;
      markAttempted(): void;
    };

export interface CustodyUnknown {
  status: 'UNKNOWN';
  txHash: null;
  reason: string;
  lostClaim: boolean;
}

export type ExecutionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: Extract<Result<never>, { ok: false }>['code'];
      error: string;
      fieldErrors?: Record<string, string[]>;
      definitelyNotOnChain?: boolean;
      receiptFailed?: boolean;
    };

export type ApprovalSubmission = (IssuanceSubmission & { claimed: TokenRequestRecord | null }) | CustodyUnknown;

type CustodySend =
  | { kind: 'RECEIPT'; receipt: TxResult; claimed: TokenRequestRecord | null }
  | { kind: 'NOT_SENT'; reason: string }
  | { kind: 'UNKNOWN'; reason: string; lostClaim: boolean }
  | { kind: 'STORE_ERROR'; reason: string };

const FIREBLOCKS_POLL_MS = 3_000;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function sendViaCustody(input: {
  chain: ChainKey;
  operation: CustodyCallOperation;
  wallet: string;
  amount: bigint;
  role: Role;
  fromWallet: string | null;
  toWallet: string | null;
  route: CustodyRoute;
  sendWithServerKey: () => Promise<TxResult>;
}): Promise<CustodySend> {
  const { chain, operation, wallet, amount, role, route } = input;
  const ledger = getLedger(chain);
  if (route.kind === 'SERVER') {
    const pending = await input.sendWithServerKey();
    const receipt = await trackTxn({
      chain,
      pending,
      operation,
      fromWallet: input.fromWallet,
      toWallet: input.toWallet,
      amount,
      role,
      onSubmitted: route.onSubmitted,
    });
    return { kind: 'RECEIPT', receipt, claimed: null };
  }

  const prepareContractCall = ledger.prepareContractCall;
  if (!prepareContractCall) {
    throw new Error(`Lỗi lập trình: ledger chain ${chain} không có prepareContractCall cho Lưu ký Fireblocks.`);
  }
  const store = getTokenRequestStore();
  const { requestId, context } = route;
  const outcome = await submitViaFireblocks(
    { requestId, note: route.note, context },
    {
      prepare: () => prepareContractCall.call(ledger, operation, [wallet, amount], context.address),
      setCustodyCall: (call) => store.setCustodyCall({ id: requestId, ...call }),
      markAttempted: () => route.markAttempted(),
      client: getFireblocksClient(),
      onCreated: async (custodyTxId) => {
        await store.attachCustodyTxId({ id: requestId, custodyTxId });
      },
      sleep,
      hashWaitMs: serverEnv().fireblocksHashWaitMs,
      pollMs: FIREBLOCKS_POLL_MS,
    },
  );
  if (outcome.kind === 'FAILED') return { kind: 'NOT_SENT', reason: outcome.reason };
  if (outcome.kind === 'UNKNOWN') return { kind: 'UNKNOWN', reason: outcome.reason, lostClaim: false };

  let claimed: TokenRequestRecord | null;
  try {
    claimed = await store.claimTxHash({ id: requestId, txHash: outcome.txHash });
  } catch (error) {
    return {
      kind: 'STORE_ERROR',
      reason: `Không gắn được mã giao dịch ${outcome.txHash} vào yêu cầu: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  if (!claimed) {
    return { kind: 'UNKNOWN', reason: 'Yêu cầu đang được đối soát ở lượt khác.', lostClaim: true };
  }
  const receipt = await trackTxn({
    chain,
    pending: { txHash: outcome.txHash, status: 'PENDING' },
    operation,
    fromWallet: input.fromWallet,
    toWallet: input.toWallet,
    amount,
    role,
    actorAddress: claimed.custodyContext?.address ?? context.address,
  });
  return { kind: 'RECEIPT', receipt, claimed };
}

export interface IssuanceSubmission {
  txHash: string;
  status: TxStatus;
  issuedAt: string | null;
}

export async function executeIssuance(input: {
  chain: ChainKey;
  project: ProjectRecord;
  spvWallet: string;
  amount: bigint;
  role: Role;
  auditContext?: string;
  onSubmitted?: (txHash: string) => Promise<void>;
  route?: CustodyRoute;
}): Promise<ExecutionResult<ApprovalSubmission>> {
  const { chain, project, spvWallet, amount, role } = input;
  const { tokenSymbol } = project;
  const ledger = getLedger(chain);
  const store = getStore();
  const context = input.auditContext ? `${input.auditContext}: ` : '';

  const vaultTargetError = vaultMintTargetError(chain, spvWallet);
  if (vaultTargetError) return err('VALIDATION', vaultTargetError);

  const minted = await ledger.isInitialSupplyMinted();
  let issuedAt = project.issuedAt;

  if (minted && issuedAt === null) {
    const reconciled = await getProjectStore().markIssued({
      id: project.id,
      issuedAt: new Date().toISOString(),
    });
    if (reconciled) {
      issuedAt = reconciled.issuedAt;
      await store.appendAudit({
        actorRole: role,
        action: 'token:mint',
        target: spvWallet,
        outcome: 'SUCCESS',
        detail:
          `${context}Đối soát mốc phát hành từ chuỗi, không phát hành thêm; ` +
          `chain ${chain}, dự án ${tokenSymbol}.`,
        chain,
      });
    } else {
      const current = await getProjectStore().findProject({ tokenSymbol, chain });
      if (!current?.issuedAt) {
        return err(
          'ORDER_STATE',
          `Chuỗi "${chain}" đã phát hành nhưng không ghi hoặc đọc lại được mốc phát hành của ` +
            `dự án ${tokenSymbol}. Cần kiểm tra cơ sở dữ liệu trước khi thử lại.`,
        );
      }
      issuedAt = current.issuedAt;
    }
  }

  const { remaining } = await remainingIssuanceCap(chain, project);
  if (amount > remaining) {
    return err(
      'ISSUANCE_CAP',
      `Phát hành ${amount} ${tokenSymbol} vượt trần còn lại ${remaining} ` +
        `(trần ${project.totalSupply} trong bảng dự án trừ tổng cung hiện tại trên chuỗi).`,
    );
  }

  const registeredSpv = minted ? await ledger.spvWallet() : null;
  if (registeredSpv && registeredSpv.toLowerCase() !== spvWallet.toLowerCase()) {
    return err(
      'VALIDATION',
      `Ví nhận phải là ví thanh toán SPV đã đăng ký trên chuỗi (${registeredSpv}), ` +
        `không phải ${spvWallet}.`,
    );
  }

  const sent = await sendViaCustody({
    chain,
    operation: minted ? 'mint' : 'mintInitialSupply',
    wallet: spvWallet,
    amount,
    role,
    fromWallet: null,
    toWallet: spvWallet,
    route: input.route ?? { kind: 'SERVER', onSubmitted: input.onSubmitted },
    sendWithServerKey: () => (minted ? ledger.mint(spvWallet, amount) : ledger.mintInitialSupply(spvWallet, amount)),
  });
  if (sent.kind === 'NOT_SENT') return { ok: false, code: 'LEDGER', error: sent.reason, definitelyNotOnChain: true };
  if (sent.kind === 'STORE_ERROR') return { ok: false, code: 'LEDGER', error: sent.reason };
  if (sent.kind === 'UNKNOWN') {
    return ok({ status: 'UNKNOWN', txHash: null, reason: sent.reason, lostClaim: sent.lostClaim });
  }
  const { receipt } = sent;

  if (receipt.status === 'FAILED') {
    await store.appendAudit({
      actorRole: role,
      action: 'token:mint',
      target: spvWallet,
      outcome: 'FAILURE',
      detail: `${context}Phát hành ${amount} ${tokenSymbol} thất bại on-chain; tx ${receipt.txHash}`,
      chain,
    });
    return { ok: false, code: 'LEDGER', error: receipt.reason ?? 'Giao dịch phát hành thất bại on-chain.', receiptFailed: true };
  }

  return ok({ txHash: receipt.txHash, status: receipt.status, issuedAt, claimed: sent.claimed });
}

async function completeDirectIssuance(input: {
  chain: ChainKey;
  project: ProjectRecord;
  spvWallet: string;
  amount: bigint;
  role: Role;
  submission: IssuanceSubmission;
}): Promise<Result<IssueInitialSupplyView>> {
  const { chain, project, spvWallet, amount, role, submission } = input;
  const { tokenSymbol } = project;
  const store = getStore();
  let issuedAt = submission.issuedAt;

  if (issuedAt === null) {
    const marked = await getProjectStore().markIssued({
      id: project.id,
      issuedAt: new Date().toISOString(),
    });
    if (!marked) {
      await store.appendAudit({
        actorRole: role,
        action: 'token:mint',
        target: spvWallet,
        outcome: 'FAILURE',
        detail:
          `Đã phát hành ${amount} ${tokenSymbol} on-chain (tx ${submission.txHash}) nhưng ` +
          `KHÔNG ghi được mốc phát hành vào bảng dự án; dòng đã bị đổi bởi lời gọi khác.`,
        chain,
      });
      return err(
        'ORDER_STATE',
        `Đã phát hành xong on-chain (tx ${submission.txHash}) nhưng bảng dự án đã được một lời gọi ` +
          `khác cập nhật trước. Đối soát bảng dự án với chuỗi trước khi làm gì tiếp.`,
      );
    }
    issuedAt = marked.issuedAt;
  }

  const after = await remainingIssuanceCap(chain, project);

  await store.appendAudit({
    actorRole: role,
    action: 'token:mint',
    target: spvWallet,
    outcome: 'SUCCESS',
    detail:
      `Phát hành ${amount} ${tokenSymbol} vào ví SPV; tổng cung trên chuỗi ` +
      `${after.supply}, trần còn lại ${after.remaining}; tx ${submission.txHash}`,
    chain,
  });

  return ok({
    chain,
    tokenSymbol,
    spvWallet,
    amount: amount.toString(),
    txHash: submission.txHash,
    status: submission.status,
    totalSupplyOnChain: after.supply.toString(),
    remainingCap: after.remaining.toString(),
    issuedAt: issuedAt ?? new Date().toISOString(),
  });
}

export async function issueInitialSupply(
  input: unknown,
): Promise<Result<IssueInitialSupplyView>> {
  const parsed = issueInitialSupplySchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, spvWallet, tokenSymbol } = parsed.data;

  try {
    const role = await authorize('demo:mint-token', spvWallet, chain, assertCanMintDemoToken);

    const project = await getProjectStore().findProject({ tokenSymbol, chain });
    if (!project) {
      return err(
        'VALIDATION',
        `Chưa có dự án "${tokenSymbol}" trên chain "${chain}". ` +
          `Trần phát hành lấy từ bảng dự án, nên phải tạo dự án trước khi phát hành.`,
      );
    }

    let amount = parsed.data.amount;
    if (amount === undefined) {
      const { remaining } = await remainingIssuanceCap(chain, project);
      if (remaining === 0n) {
        return err(
          'ISSUANCE_CAP',
          `Dự án "${tokenSymbol}" đã phát hành chạm trần ${project.totalSupply}; không còn gì để phát hành.`,
        );
      }
      amount = remaining;
    }

    const submitted = await executeIssuance({ chain, project, spvWallet, amount, role });
    if (!submitted.ok) return submitted;
    if (submitted.data.status === 'UNKNOWN') {
      throw new Error('Lỗi lập trình: đường phát hành thử nhận kết quả chưa rõ của Lưu ký Fireblocks.');
    }
    return await completeDirectIssuance({
      chain,
      project,
      spvWallet,
      amount,
      role,
      submission: submitted.data,
    });
  } catch (error) {
    return toResult(error);
  }
}

export interface IssuanceStatusView {
  chain: ChainKey;
  tokenSymbol: string;
  plannedTotalSupply: string;
  totalSupplyOnChain: string;
  remainingCap: string;
  issuedAt: string | null;
  spvWallet: string | null;
}

export async function getIssuanceStatus(input: unknown): Promise<Result<IssuanceStatusView>> {
  const parsed = issueInitialSupplySchema
    .omit({ spvWallet: true })
    .safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, tokenSymbol } = parsed.data;

  try {
    await authorize('balance:read', null, chain);

    const project = await getProjectStore().findProject({ tokenSymbol, chain });
    if (!project) {
      return err('VALIDATION', `Chưa có dự án "${tokenSymbol}" trên chain "${chain}".`);
    }

    const [cap, spvWallet] = await Promise.all([
      remainingIssuanceCap(chain, project),
      getLedger(chain).spvWallet(),
    ]);

    return ok({
      chain,
      tokenSymbol,
      plannedTotalSupply: project.totalSupply,
      totalSupplyOnChain: cap.supply.toString(),
      remainingCap: cap.remaining.toString(),
      issuedAt: project.issuedAt,
      spvWallet,
    });
  } catch (error) {
    return toResult(error);
  }
}
