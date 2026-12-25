import 'server-only';

import { readStep } from '@/lib/diagnostics/read-trace';

import type { ChainKey, TxResult } from '@bidv/shared';
import { getLedger, LedgerNotImplementedError } from '@/lib/ledger';
import { fireblocksConfig } from '@/lib/custody/fireblocks-config';
import { getFireblocksClient } from '@/lib/custody/fireblocks-client';
import { fireblocksCallMismatch, reconcileViaFireblocks } from '@/lib/custody/fireblocks-execution';
import { assertCan, can, type Role } from '@/lib/rbac';
import { currentActorId, currentRole } from '@/lib/rbac/session';
import { SAMPLE_ACCOUNTS } from '@/lib/session/channel';
import {
  APPROVAL_HISTORY_LIMIT,
  getProjectStore,
  getStore,
  getTokenRequestStore,
  type NewAudit,
  type ProjectRecord,
  type TokenRequestCustodyContext,
  type TokenRequestRecord,
  type TokenRequestStatus,
} from '@/lib/store';
import { custodyFor, getCustodyState, getCustodyStateForLayout, type CustodyState } from './custody.service';
import { authorize, toResult } from './authorize';
import {
  executeIssuance,
  sendViaCustody,
  type ApprovalSubmission,
  type CustodyRoute,
  type ExecutionResult,
  readSupplyMetrics,
  remainingIssuanceCap,
  signerAddressOrNull,
  vaultMintTargetError,
} from './issuance.service';
import { formatAmount } from '@/lib/format';
import { err, ok, type Result } from './result';
import {
  approveTokenRequestSchema,
  chainSchema,
  createTokenRequestSchema,
  reconcileTokenRequestSchema,
  rejectTokenRequestSchema,
  tokenInfoQuerySchema,
  tokenRequestDetailSchema,
  tokenRequestQuerySchema,
} from './schemas';
import { readRecallPhase } from './recall.service';
import { tradingBlocked } from './recall-phase';

export interface RequestCheck {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface TokenRequestCheckView {
  checks: RequestCheck[];
  allPassed: boolean;
}

export interface CreatedTokenRequestView {
  request: TokenRequestRecord;
  checks: RequestCheck[];
}

export type TokenRequestOutcomeView = TokenRequestRecord & { notice?: string };

export interface PendingWorkView {
  draft: number;
  approval: number;
}

interface RequestDraft {
  chain: ChainKey;
  tokenSymbol: string;
  type: 'MINT' | 'BURN';
  amount: bigint;
  wallet?: string;
  burnSource?: 'UNDISTRIBUTED' | 'TOTAL_SUPPLY';
}

interface Evaluation {
  checks: RequestCheck[];
  project: ProjectRecord | null;
  wallet: string | null;
}

const check = (key: string, label: string, passed: boolean, detail: string): RequestCheck => ({
  key,
  label,
  passed,
  detail,
});

const failedOf = (checks: RequestCheck[]) => checks.filter((c) => !c.passed);

const toFieldErrors = (checks: RequestCheck[]): Record<string, string[]> =>
  Object.fromEntries(failedOf(checks).map((c) => [c.key, [c.detail]]));

const describeFailed = (checks: RequestCheck[]): string =>
  failedOf(checks)
    .map((c) => `${c.label}: ${c.detail}`)
    .join('; ');

async function evaluate(draft: RequestDraft): Promise<Evaluation> {
  const { chain, tokenSymbol, type, amount } = draft;
  const checks: RequestCheck[] = [];

  const project = await getProjectStore().findProject({ tokenSymbol, chain });
  checks.push(
    check(
      'project',
      'Dự án tồn tại',
      project !== null,
      project
        ? `Dự án "${project.name}" trên chuỗi "${chain}".`
        : `Chưa có dự án "${tokenSymbol}" trên chuỗi "${chain}".`,
    ),
  );
  if (!project) return { checks, project, wallet: null };

  const ledger = getLedger(chain);
  const spv = await ledger.spvWallet();

  if (type === 'MINT') {
    let settlementMode: boolean | null = null;
    try { settlementMode = await ledger.isSettlementMode(); }
    catch (error) { if (!(error instanceof LedgerNotImplementedError)) throw error; }
    const recallBlock = tradingBlocked(await readRecallPhase(chain), settlementMode);
    checks.push(check(
      'recall',
      'Dự án chưa tới hạn thu hồi',
      !recallBlock.blocked,
      recallBlock.message ?? 'Dự án chưa tới hạn thu hồi.',
    ));
    const { cap, supply, remaining } = await remainingIssuanceCap(chain, project);
    checks.push(
      check(
        'cap',
        'Không vượt trần còn lại',
        amount <= remaining,
        `Số lượng ${formatAmount(amount)}; trần còn lại ${formatAmount(remaining)} (trần ${formatAmount(cap)} trừ tổng cung ${formatAmount(supply)}).`,
      ),
    );

    const wallet = draft.wallet ?? '';
    const vaultTargetError = vaultMintTargetError(chain, wallet);
    const [whitelisted, frozen] = await Promise.all([
      ledger.isWhitelisted(wallet),
      ledger.isFrozen(wallet),
    ]);
    const matchesVault = vaultTargetError === null;
    const matchesSpv = spv === null || spv.toLowerCase() === wallet.toLowerCase();
    checks.push(
      check(
        'wallet',
        'Ví đích hợp lệ',
        whitelisted && !frozen && matchesVault && matchesSpv,
        !matchesVault
          ? vaultTargetError ?? 'Ví đích không phải vault thanh toán SPV.'
          : !matchesSpv
          ? `Ví đích phải là ví thanh toán SPV đã đăng ký trên chuỗi (${spv}).`
          : !whitelisted
            ? `Ví ${wallet} chưa được whitelist.`
            : frozen
              ? `Ví ${wallet} đang bị đóng băng.`
              : `Ví ${wallet} đã whitelist, không bị đóng băng.`,
      ),
    );

    return { checks, project, wallet };
  }

  checks.push(
    check(
      'wallet',
      'Có ví thanh toán SPV trên chuỗi',
      spv !== null,
      spv ? `Đốt tại ví SPV ${spv}.` : 'Chưa phát hành lần nào nên chưa có ví SPV để đốt.',
    ),
  );
  if (!spv) return { checks, project, wallet: null };

  const metrics = await readSupplyMetrics(chain, project);
  const undistributed = BigInt(metrics.undistributed);
  const circulating = BigInt(metrics.circulating);

  checks.push(
    check(
      'undistributed',
      'Không vượt phần chưa phân phối',
      amount <= undistributed,
      `Số lượng ${formatAmount(amount)}; phần chưa phân phối trong ví SPV ${formatAmount(undistributed)}.`,
    ),
  );
  if (draft.burnSource === 'TOTAL_SUPPLY') {
    const totalSupply = BigInt(metrics.totalSupply);
    checks.push(
      check(
        'fullSupply',
        'Số lượng bằng tổng cung',
        amount === totalSupply,
        `Số lượng ${formatAmount(amount)}; tổng cung hiện tại ${formatAmount(totalSupply)}.`,
      ),
    );
    checks.push(
      check(
        'circulation',
        'Không còn token đang lưu hành',
        circulating === 0n,
        circulating === 0n
          ? 'Toàn bộ nguồn cung còn trong ví SPV.'
          : `Còn ${formatAmount(circulating)} token đang lưu hành ngoài ví SPV, không đốt theo toàn bộ nguồn cung.`,
      ),
    );
  }
  return { checks, project, wallet: spv };
}

const draftOf = (request: TokenRequestRecord): RequestDraft => ({
  chain: request.chain,
  tokenSymbol: request.tokenSymbol,
  type: request.type,
  amount: BigInt(request.amount),
  wallet: request.type === 'MINT' ? request.wallet : undefined,
  burnSource: request.burnSource ?? undefined,
});

async function audit(input: {
  role: Role;
  action: 'order:draft' | 'order:approve';
  target: string | null;
  outcome: 'SUCCESS' | 'FAILURE' | 'DENIED';
  detail: string;
  chain: ChainKey | null;
}): Promise<void> {
  await getStore().appendAudit({
    actorRole: input.role,
    action: input.action,
    target: input.target,
    outcome: input.outcome,
    detail: input.detail,
    chain: input.chain,
  });
}

export async function previewTokenRequest(
  input: unknown,
): Promise<Result<TokenRequestCheckView>> {
  const parsed = createTokenRequestSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  try {
    const role = await currentRole();
    const permitted = can(role, 'order:draft');
    const { checks } = await evaluate(parsed.data);
    const all = [
      check(
        'permission',
        'Người lập có quyền lập yêu cầu',
        permitted,
        permitted ? `Vai ${role} có quyền lập.` : `Vai ${role} không có quyền lập yêu cầu.`,
      ),
      ...checks,
    ];
    return ok({ checks: all, allPassed: failedOf(all).length === 0 });
  } catch (error) {
    return toResult(error);
  }
}

export async function createTokenRequest(
  input: unknown,
): Promise<Result<CreatedTokenRequestView>> {
  const parsed = createTokenRequestSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const data = parsed.data;
  const label = `${data.type} ${data.amount} ${data.tokenSymbol}`;

  try {
    const role = await authorize('order:draft', label, data.chain);
    const makerId = await currentActorId(role);

    const evaluation = await evaluate(data);
    const checks = [
      check('permission', 'Người lập có quyền lập yêu cầu', true, `Vai ${role} có quyền lập.`),
      ...evaluation.checks,
    ];

    if (failedOf(checks).length > 0 || !evaluation.wallet) {
      await audit({
        role,
        action: 'order:draft',
        target: label,
        outcome: 'FAILURE',
        detail: `${makerId} lập yêu cầu ${label} bị chặn: ${describeFailed(checks)}`,
        chain: data.chain,
      });
      return err(
        'REQUEST_CHECK',
        `Chưa lập được yêu cầu: ${describeFailed(checks)}`,
        toFieldErrors(checks),
      );
    }

    const request = await getTokenRequestStore().createRequest({
      chain: data.chain,
      tokenSymbol: data.tokenSymbol,
      type: data.type,
      amount: data.amount.toString(),
      burnSource: data.type === 'BURN' ? data.burnSource : null,
      wallet: evaluation.wallet,
      reason: data.reason,
      documentRef: data.documentRef ?? null,
      effectiveDate: data.effectiveDate ?? null,
      note: data.note ?? null,
      makerId,
      makerRole: role,
    });

    await audit({
      role,
      action: 'order:draft',
      target: request.id,
      outcome: 'SUCCESS',
      detail: `${makerId} lập yêu cầu ${label}, chờ duyệt.`,
      chain: data.chain,
    });
    return ok({ request, checks });
  } catch (error) {
    return toResult(error);
  }
}

async function loadForDecision(
  requestId: string,
  role: Role,
  verb: 'duyệt' | 'từ chối',
): Promise<Result<{ request: TokenRequestRecord; checkerId: string }>> {
  const checkerId = await currentActorId(role);
  const request = await getTokenRequestStore().findRequest(requestId);
  if (!request) {
    return err('VALIDATION', `Không có yêu cầu ${requestId}.`);
  }
  if (request.status !== 'PENDING') {
    return err(
      'REQUEST_STATE',
      `Yêu cầu ${requestId} đang ở trạng thái ${request.status}, không còn chờ ${verb}.`,
    );
  }
  if (request.makerId === checkerId) {
    await audit({
      role,
      action: 'order:approve',
      target: requestId,
      outcome: 'DENIED',
      detail: `${checkerId} tự ${verb} yêu cầu do chính mình lập, bị chặn.`,
      chain: request.chain,
    });
    return err(
      'SELF_APPROVAL',
      `Người lập (${checkerId}) không được ${verb} yêu cầu của chính mình, kể cả khi có quyền.`,
    );
  }
  return ok({ request, checkerId });
}

export async function approveTokenRequest(
  input: unknown,
): Promise<Result<TokenRequestOutcomeView>> {
  const parsed = approveTokenRequestSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { requestId, chain: selectedChain } = parsed.data;

  try {
    const role = await authorize('order:approve', requestId, selectedChain);
    const loaded = await loadForDecision(requestId, role, 'duyệt');
    if (!loaded.ok) return loaded;
    const { request, checkerId } = loaded.data;
    const { chain } = request;
    if (chain !== selectedChain) {
      return err(
        'REQUEST_CHECK',
        `Yêu cầu ${requestId} thuộc chain ${chain}, không phải chain đang chọn ${selectedChain}.`,
      );
    }

    const evaluation = await evaluate(draftOf(request));
    const walletMoved =
      evaluation.wallet !== null && evaluation.wallet.toLowerCase() !== request.wallet.toLowerCase();
    const checks = walletMoved
      ? [
          ...evaluation.checks,
          check('wallet', 'Ví tác động không đổi', false, `Ví lúc lập ${request.wallet}, nay ${evaluation.wallet}.`),
        ]
      : evaluation.checks;
    if (failedOf(checks).length > 0 || !evaluation.project) {
      await audit({
        role,
        action: 'order:approve',
        target: requestId,
        outcome: 'FAILURE',
        detail: `${checkerId} duyệt yêu cầu ${requestId} bị chặn vì điều kiện đã đổi: ${describeFailed(checks)}`,
        chain,
      });
      return err(
        'REQUEST_CHECK',
        `Điều kiện đã đổi so với lúc lập, chưa duyệt được: ${describeFailed(checks)}`,
        toFieldErrors(checks),
      );
    }

    const custodyCheck = await decideCustody(request);
    if (!custodyCheck.ok) {
      await audit({
        role,
        action: 'order:approve',
        target: requestId,
        outcome: 'FAILURE',
        detail: `${checkerId} duyệt yêu cầu ${requestId} bị chặn: ${custodyCheck.error}`,
        chain,
      });
      return err('REQUEST_CHECK', custodyCheck.error);
    }
    const { custody, custodyContext } = custodyCheck.data;

    const store = getTokenRequestStore();
    const claimed = await store.transitionRequest({
      id: requestId,
      from: ['PENDING'],
      to: 'EXECUTING',
      checkerId,
      checkerRole: role,
      custody,
      ...(custodyContext ? { custodyContext } : {}),
    });
    if (!claimed) {
      return err('REQUEST_STATE', `Yêu cầu ${requestId} vừa được một lần duyệt khác xử lý.`);
    }

    let submitted = false;
    const onSubmitted = async (txHash: string) => {
      submitted = true;
      await store.attachRequestTxHash({ id: requestId, txHash });
    };
    let fireblocksAttempted = false;
    const route: CustodyRoute =
      custody === 'FIREBLOCKS' && claimed.custodyContext
        ? {
            kind: 'FIREBLOCKS',
            requestId,
            context: claimed.custodyContext,
            note: `IN-04 ${request.type} ${requestId}`,
            markAttempted: () => {
              fireblocksAttempted = true;
            },
          }
        : { kind: 'SERVER', onSubmitted };
    const via = custody === 'FIREBLOCKS' ? ' qua Fireblocks' : '';

    try {
      const amount = BigInt(request.amount);
      const auditContext = `Duyệt yêu cầu ${requestId} (lập bởi ${request.makerId}, duyệt bởi ${checkerId})`;
      const outcome: ExecutionResult<ApprovalSubmission> =
        request.type === 'MINT'
          ? await executeIssuance({
              chain,
              project: evaluation.project,
              spvWallet: request.wallet,
              amount,
              role,
              auditContext,
              route,
            })
          : await executeBurn({ chain, wallet: request.wallet, amount, role, auditContext, route });

      if (!outcome.ok) {
        if (fireblocksAttempted && !outcome.definitelyNotOnChain && !outcome.receiptFailed) {
          return await keepExecuting({
            requestId,
            role,
            chain,
            detail:
              `${checkerId} duyệt yêu cầu ${request.type} ${request.amount} ${request.tokenSymbol}${via}: ` +
              `đã gửi Fireblocks, chưa rõ kết quả (${outcome.error}), cần đối soát.`,
            notice: `Đã gửi Fireblocks, chưa rõ kết quả (${outcome.error}); bấm Đối soát sau.`,
          });
        }
        await store.transitionRequest({
          id: requestId,
          from: ['EXECUTING'],
          to: 'FAILED',
          failureReason: outcome.error,
        });
        if (custody === 'FIREBLOCKS') {
          await audit({
            role,
            action: 'order:approve',
            target: requestId,
            outcome: 'FAILURE',
            detail: `${auditContext}${via}: không thực hiện được (${outcome.error}).`,
            chain,
          });
        }
        return { ok: false, code: outcome.code, error: outcome.error, fieldErrors: outcome.fieldErrors };
      }

      const result = outcome.data;
      if (result.status === 'UNKNOWN') {
        if (result.lostClaim) {
          const current = await store.findRequest(requestId);
          return current
            ? ok({ ...current, notice: result.reason })
            : err('REQUEST_STATE', `Không đọc lại được yêu cầu ${requestId}.`);
        }
        return await keepExecuting({
          requestId,
          role,
          chain,
          detail:
            `${checkerId} duyệt yêu cầu ${request.type} ${request.amount} ${request.tokenSymbol}${via}: ` +
            `đã gửi Fireblocks, chưa rõ kết quả, cần đối soát (${result.reason}).`,
          notice: result.reason,
        });
      }

      const { txHash } = result;
      const executed = result.claimed ?? request;
      const fireblocksNote = executed.custodyTxId ? `; mã Fireblocks ${executed.custodyTxId}` : '';
      if (result.status !== 'CONFIRMED') {
        await audit({
          role,
          action: 'order:approve',
          target: requestId,
          outcome: 'SUCCESS',
          detail:
            `${checkerId} duyệt yêu cầu ${request.type} ${request.amount} ${request.tokenSymbol}${via}; ` +
            `tx ${txHash}: đã gửi, chưa có biên nhận, cần đối soát${fireblocksNote}.`,
          chain,
        });
        const current = await store.findRequest(requestId);
        return current ? ok(current) : err('REQUEST_STATE', `Không đọc lại được yêu cầu ${requestId}.`);
      }

      if (custody === 'FIREBLOCKS') {
        const blocked = await mismatchBlock({ request: executed, role, chain, auditContext });
        if (blocked) return blocked;
      }

      return await finalizeConfirmed({
        request,
        role,
        auditContext,
        txHash,
        approveDetail: `${checkerId} duyệt yêu cầu ${request.type} ${request.amount} ${request.tokenSymbol}${via}; tx ${txHash}${fireblocksNote}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const unsure = submitted || fireblocksAttempted;
      if (!unsure) {
        await store.transitionRequest({
          id: requestId,
          from: ['EXECUTING'],
          to: 'FAILED',
          failureReason: message,
        });
      }
      await audit({
        role,
        action: 'order:approve',
        target: requestId,
        outcome: 'FAILURE',
        detail: unsure
          ? `Duyệt yêu cầu ${requestId}${via}: đã gửi giao dịch nhưng chưa biết kết cục (${message}); cần đối soát.`
          : `Duyệt yêu cầu ${requestId}: không gửi được giao dịch (${message}).`,
        chain,
      });
      throw error;
    }
  } catch (error) {
    return toResult(error);
  }
}

async function executeBurn(input: {
  chain: ChainKey;
  wallet: string;
  amount: bigint;
  role: Role;
  auditContext: string;
  route: CustodyRoute;
}): Promise<ExecutionResult<ApprovalSubmission>> {
  const { chain, wallet, amount, role } = input;
  const sent = await sendViaCustody({
    chain,
    operation: 'burn',
    wallet,
    amount,
    role,
    fromWallet: wallet,
    toWallet: null,
    route: input.route,
    sendWithServerKey: () => getLedger(chain).burn(wallet, amount),
  });
  if (sent.kind === 'NOT_SENT') return { ok: false, code: 'LEDGER', error: sent.reason, definitelyNotOnChain: true };
  if (sent.kind === 'STORE_ERROR') return { ok: false, code: 'LEDGER', error: sent.reason };
  if (sent.kind === 'UNKNOWN') {
    return ok({ status: 'UNKNOWN', txHash: null, reason: sent.reason, lostClaim: sent.lostClaim });
  }
  const { receipt } = sent;
  if (receipt.status === 'FAILED') {
    await getStore().appendAudit({
      actorRole: role,
      action: 'token:burn',
      target: wallet,
      outcome: 'FAILURE',
      detail: `${input.auditContext}: đốt ${amount} tại ví SPV thất bại; tx ${receipt.txHash}`,
      chain,
    });
    return { ok: false, code: 'LEDGER', error: receipt.reason ?? 'Giao dịch đốt thất bại on-chain.', receiptFailed: true };
  }
  return ok({ txHash: receipt.txHash, status: receipt.status, issuedAt: null, claimed: sent.claimed });
}

async function decideCustody(
  request: TokenRequestRecord,
): Promise<Result<{ custody: 'SERVER' | 'FIREBLOCKS'; custodyContext: TokenRequestCustodyContext | null }>> {
  const { chain } = request;
  let state: CustodyState;
  try {
    state = await getCustodyState();
  } catch {
    return err('REQUEST_CHECK', 'Không đọc được trạng thái Lưu ký Fireblocks; thử lại.');
  }
  const choice = custodyFor(chain, state);
  if (choice === 'SERVER') return ok({ custody: 'SERVER', custodyContext: null });
  if (choice === 'UNRESOLVED' || !state.scope.ok) {
    const reason = state.scope.ok ? 'không đọc được' : state.scope.reason;
    return err('REQUEST_CHECK', `Bảng chain của Lưu ký Fireblocks sai (${reason}); chưa duyệt được.`);
  }
  const { config, reason } = fireblocksConfig();
  if (!state.configured || !config) {
    return err(
      'REQUEST_CHECK',
      `Lưu ký Fireblocks đang bật nhưng thiếu cấu hình (${state.configError ?? reason}); chưa duyệt được.`,
    );
  }
  const assetId = state.scope.chainAssets[chain];
  if (!assetId) return err('REQUEST_CHECK', `Bảng chain của Lưu ký Fireblocks không có chain ${chain}.`);

  const ledger = getLedger(chain);
  if (!ledger.projectTokenRolesOf || !ledger.prepareContractCall || !ledger.transactionCallOf) {
    throw new Error(`Lỗi lập trình: ledger chain ${chain} không hỗ trợ Lưu ký Fireblocks.`);
  }
  const roles = await ledger.projectTokenRolesOf(config.vaultAddress);
  const needed = request.type === 'MINT' ? 'MINTER_ROLE' : 'AGENT_ROLE';
  if (!(request.type === 'MINT' ? roles.minter : roles.agent)) {
    return err('REQUEST_CHECK', `Vault Fireblocks ${config.vaultAddress} chưa có quyền ${needed} trên ProjectToken.`);
  }
  return ok({
    custody: 'FIREBLOCKS',
    custodyContext: {
      configRef: config.configRef,
      vaultId: config.vaultId,
      address: config.vaultAddress,
      assetId,
      chain,
      contract: null,
      callDataHash: null,
    },
  });
}

async function keepExecuting(input: {
  requestId: string;
  role: Role;
  chain: ChainKey;
  detail: string;
  notice: string;
}): Promise<Result<TokenRequestOutcomeView>> {
  await audit({
    role: input.role,
    action: 'order:approve',
    target: input.requestId,
    outcome: 'SUCCESS',
    detail: input.detail,
    chain: input.chain,
  });
  const current = await getTokenRequestStore().findRequest(input.requestId);
  return current
    ? ok({ ...current, notice: input.notice })
    : err('REQUEST_STATE', `Không đọc lại được yêu cầu ${input.requestId}.`);
}

async function mismatchBlock(input: {
  request: TokenRequestRecord;
  role: Role;
  chain: ChainKey;
  auditContext: string;
}): Promise<Result<TokenRequestOutcomeView> | null> {
  const { request, role, chain } = input;
  const mismatch = await fireblocksCallMismatch(request);
  if (mismatch === null) return null;
  const notice = `Giao dịch ${request.txHash} không khớp lời gọi đã chuẩn bị; cần đối soát tay.`;
  await audit({
    role,
    action: 'order:approve',
    target: request.id,
    outcome: 'FAILURE',
    detail: `${input.auditContext} qua Fireblocks: ${notice} Trường lệch: ${mismatch}.`,
    chain,
  });
  const current = await getTokenRequestStore().findRequest(request.id);
  return current ? ok({ ...current, notice }) : err('REQUEST_STATE', `Không đọc lại được yêu cầu ${request.id}.`);
}

const notFinalizedMessage = (requestId: string, why: string) =>
  `Giao dịch của yêu cầu ${requestId} đã xác nhận trên chuỗi, chưa chốt được (${why}). ` +
  'Yêu cầu giữ trạng thái Đang thực hiện; bấm Đối soát lại.';

async function finalizeConfirmed(input: {
  request: TokenRequestRecord;
  role: Role;
  auditContext: string;
  txHash: string;
  approveDetail: string;
}): Promise<Result<TokenRequestRecord>> {
  const { request, role, auditContext, txHash } = input;
  const { chain } = request;

  let tokenAudit: NewAudit;
  let markIssuedProjectId: string | undefined;
  if (request.type === 'MINT') {
    let after: Awaited<ReturnType<typeof remainingIssuanceCap>>;
    try {
      const project = await getProjectStore().findProject({ tokenSymbol: request.tokenSymbol, chain });
      if (!project) throw new Error(`không còn dự án ${request.tokenSymbol} trên chain ${chain}`);
      markIssuedProjectId = project.id;
      after = await remainingIssuanceCap(chain, project);
    } catch (error) {
      return err('LEDGER', notFinalizedMessage(request.id, errorMessage(error)));
    }
    tokenAudit = {
      actorRole: role,
      action: 'token:mint',
      target: request.wallet,
      outcome: 'SUCCESS',
      detail:
        `${auditContext}: Phát hành ${request.amount} ${request.tokenSymbol} vào ví SPV; tổng cung trên chuỗi ` +
        `${after.supply}, trần còn lại ${after.remaining}; tx ${txHash}`,
      chain,
    };
  } else {
    tokenAudit = {
      actorRole: role,
      action: 'token:burn',
      target: request.wallet,
      outcome: 'SUCCESS',
      detail: `${auditContext}: đốt ${request.amount} tại ví SPV xong; tx ${txHash}`,
      chain,
    };
  }

  let finalized: TokenRequestRecord | null;
  try {
    finalized = await getTokenRequestStore().finalizeTokenRequest({
      id: request.id,
      to: 'COMPLETED',
      txHash,
      markIssuedProjectId,
      audits: [
        tokenAudit,
        {
          actorRole: role,
          action: 'order:approve',
          target: request.id,
          outcome: 'SUCCESS',
          detail: input.approveDetail,
          chain,
        },
      ],
    });
  } catch (error) {
    return err('LEDGER', notFinalizedMessage(request.id, errorMessage(error)));
  }
  return finalized
    ? ok(finalized)
    : err('REQUEST_STATE', `Yêu cầu ${request.id} đã được chốt ở lượt khác.`);
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

const RECONCILE_RECEIPT_TIMEOUT_MS = 1_000;

async function syncTxnFromReceipt(
  request: TokenRequestRecord,
  receipt: TxResult,
  role: Role,
): Promise<void> {
  const store = getStore();
  const existing = await store.findTxnByHash(request.chain, receipt.txHash);
  if (existing) {
    if (receipt.status !== 'PENDING') {
      await store.updateTxnStatus(existing.id, receipt.status, receipt.reason);
    }
    return;
  }
  if (request.custody === 'FIREBLOCKS') return;
  await store.saveTxn({
    chain: request.chain,
    operation: request.type === 'MINT' ? 'mint' : 'burn',
    txHash: receipt.txHash,
    status: receipt.status,
    fromWallet: request.type === 'MINT' ? null : request.wallet,
    toWallet: request.type === 'MINT' ? request.wallet : null,
    amount: request.amount,
    reason: receipt.reason ?? null,
    actorRole: role,
    actorAddress: await signerAddressOrNull(request.chain),
  });
}

export async function reconcileTokenRequest(
  input: unknown,
): Promise<Result<TokenRequestOutcomeView>> {
  const parsed = reconcileTokenRequestSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { requestId, chain: selectedChain } = parsed.data;

  try {
    const role = await authorize('order:approve', requestId, selectedChain);
    const actorId = await currentActorId(role);
    let request = await getTokenRequestStore().findRequest(requestId);
    if (!request) {
      return err('VALIDATION', `Không có yêu cầu ${requestId}.`);
    }
    if (request.chain !== selectedChain) {
      return err(
        'REQUEST_CHECK',
        `Yêu cầu ${requestId} thuộc chain ${request.chain}, không phải chain đang chọn ${selectedChain}.`,
      );
    }
    if (request.status !== 'EXECUTING') {
      return err(
        'REQUEST_STATE',
        `Yêu cầu ${requestId} đang ở trạng thái ${request.status}, không còn chờ đối soát.`,
      );
    }
    if (!request.txHash) {
      if (request.custody !== 'FIREBLOCKS') {
        return err(
          'REQUEST_STATE',
          `Yêu cầu ${requestId} chưa có mã giao dịch, không đối soát được bằng biên nhận; cần đối soát tay.`,
        );
      }
      const attached = await reconcileFireblocksHash(request, role, actorId);
      if (!attached.ok || attached.data.notice !== undefined || attached.data.status !== 'EXECUTING') {
        return attached;
      }
      request = attached.data;
    }
    const { chain } = request;
    const txHash = request.txHash as string;

    let receipt: TxResult;
    try {
      receipt = await getLedger(chain).waitReceipt(txHash, RECONCILE_RECEIPT_TIMEOUT_MS);
    } catch {
      receipt = { txHash, status: 'PENDING' };
    }
    await syncTxnFromReceipt(request, receipt, role);

    const auditContext = `Đối soát yêu cầu ${requestId} (lập bởi ${request.makerId}, đối soát bởi ${actorId})`;
    if (receipt.status === 'CONFIRMED') {
      if (request.custody === 'FIREBLOCKS') {
        const blocked = await mismatchBlock({ request, role, chain, auditContext });
        if (blocked) return blocked;
      }
      return await finalizeConfirmed({
        request,
        role,
        auditContext,
        txHash,
        approveDetail:
          `${actorId} đối soát yêu cầu ${request.type} ${request.amount} ${request.tokenSymbol}: ` +
          `biên nhận CONFIRMED, chốt hoàn tất; tx ${txHash}`,
      });
    }

    if (receipt.status === 'FAILED') {
      const reason = receipt.reason ?? 'Giao dịch thất bại on-chain.';
      const failed = await getTokenRequestStore().finalizeTokenRequest({
        id: requestId,
        to: 'FAILED',
        failureReason: reason,
        audits: [
          {
            actorRole: role,
            action: 'order:approve',
            target: requestId,
            outcome: 'FAILURE',
            detail: `${auditContext}: biên nhận FAILED (${reason}); tx ${txHash}`,
            chain,
          },
        ],
      });
      return failed
        ? ok(failed)
        : err('REQUEST_STATE', `Yêu cầu ${requestId} đã được chốt ở lượt khác.`);
    }

    return ok(request);
  } catch (error) {
    return toResult(error);
  }
}

async function reconcileFireblocksHash(
  request: TokenRequestRecord,
  role: Role,
  actorId: string,
): Promise<Result<TokenRequestOutcomeView>> {
  const store = getTokenRequestStore();
  const { config } = fireblocksConfig();
  const verdict = await reconcileViaFireblocks(request, {
    currentConfig: config,
    client: config ? getFireblocksClient() : null,
  });
  if (verdict.kind === 'WAIT') {
    if (verdict.fireblocksId && !request.custodyTxId) await noteCustodyTxId(request.id, verdict.fireblocksId);
    return ok({ ...request, notice: verdict.message });
  }
  if (verdict.kind === 'FAILED') {
    const failed = await store.finalizeTokenRequest({
      id: request.id,
      to: 'FAILED',
      failureReason: verdict.reason,
      audits: [
        {
          actorRole: role,
          action: 'order:approve',
          target: request.id,
          outcome: 'FAILURE',
          detail: `Đối soát yêu cầu ${request.id} (đối soát bởi ${actorId}) qua Fireblocks: ${verdict.reason}`,
          chain: request.chain,
        },
      ],
    });
    return failed ? ok(failed) : err('REQUEST_STATE', `Yêu cầu ${request.id} đã được chốt ở lượt khác.`);
  }

  if (!request.custodyTxId) await noteCustodyTxId(request.id, verdict.fireblocksId);
  const claimed = await store.claimTxHash({ id: request.id, txHash: verdict.txHash });
  if (!claimed) {
    const current = await store.findRequest(request.id);
    return ok({ ...(current ?? request), notice: 'Yêu cầu đang được đối soát ở lượt khác.' });
  }
  try {
    await getStore().saveTxn({
      chain: claimed.chain,
      operation: claimed.type === 'MINT' ? 'mint' : 'burn',
      txHash: verdict.txHash,
      status: 'PENDING',
      fromWallet: claimed.type === 'MINT' ? null : claimed.wallet,
      toWallet: claimed.type === 'MINT' ? claimed.wallet : null,
      amount: claimed.amount,
      reason: null,
      actorRole: role,
      actorAddress: claimed.custodyContext?.address ?? null,
    });
  } catch (error) {
    console.error(`[fireblocks] Không ghi được dòng Txn cho yêu cầu ${claimed.id}:`, errorMessage(error));
  }
  return ok(claimed);
}

async function noteCustodyTxId(id: string, custodyTxId: string): Promise<void> {
  try {
    await getTokenRequestStore().attachCustodyTxId({ id, custodyTxId });
  } catch (error) {
    console.error(`[fireblocks] Không ghi được mã Fireblocks cho yêu cầu ${id}:`, errorMessage(error));
  }
}

export async function rejectTokenRequest(
  input: unknown,
): Promise<Result<TokenRequestRecord>> {
  const parsed = rejectTokenRequestSchema.safeParse(input);
  if (!parsed.success) {
    try {
      const raw = (input ?? {}) as { requestId?: unknown };
      await audit({
        role: await currentRole(),
        action: 'order:approve',
        target: typeof raw.requestId === 'string' ? raw.requestId : null,
        outcome: 'FAILURE',
        detail: `Từ chối bị chặn: ${parsed.error.issues.map((i) => i.message).join('; ')}`,
        chain: null,
      });
    } catch {
    }
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { requestId, chain: selectedChain, reason } = parsed.data;

  try {
    const role = await authorize('order:approve', requestId, selectedChain);
    const loaded = await loadForDecision(requestId, role, 'từ chối');
    if (!loaded.ok) return loaded;
    const { request, checkerId } = loaded.data;
    if (request.chain !== selectedChain) {
      return err(
        'REQUEST_CHECK',
        `Yêu cầu ${requestId} thuộc chain ${request.chain}, không phải chain đang chọn ${selectedChain}.`,
      );
    }

    const rejected = await getTokenRequestStore().transitionRequest({
      id: requestId,
      from: ['PENDING'],
      to: 'REJECTED',
      checkerId,
      checkerRole: role,
      rejectReason: reason,
    });
    if (!rejected) {
      return err('REQUEST_STATE', `Yêu cầu ${requestId} vừa được một lần xử lý khác đóng.`);
    }

    await audit({
      role,
      action: 'order:approve',
      target: requestId,
      outcome: 'SUCCESS',
      detail: `${checkerId} từ chối yêu cầu ${request.type} ${request.amount} ${request.tokenSymbol}: ${reason}`,
      chain: request.chain,
    });
    return ok(rejected);
  } catch (error) {
    return toResult(error);
  }
}

export async function listTokenRequests(input: unknown): Promise<Result<TokenRequestRecord[]>> {
  const parsed = tokenRequestQuerySchema.safeParse(input ?? {});
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  try {
    const role = await authorize('ops:read', null, parsed.data.chain ?? null);
    const { mine, ...filters } = parsed.data;
    const makerId = mine ? await currentActorId(role) : undefined;
    return ok(await getTokenRequestStore().listRequests({ ...filters, makerId }));
  } catch (error) {
    return toResult(error);
  }
}

export async function countPendingWork(
  role: Role,
  actorId: string,
  chain?: ChainKey,
): Promise<PendingWorkView> {
  const store = getTokenRequestStore();
  const [draft, approval] = await Promise.all([
    can(role, 'order:draft')
      ? store.countRequests({ chain, status: 'PENDING', makerId: actorId })
      : Promise.resolve(0),
    can(role, 'order:approve')
      ? store.countRequests({ chain, status: 'PENDING', excludeMakerId: actorId })
      : Promise.resolve(0),
  ]);
  return { draft, approval };
}

export async function getPendingWork(chain: unknown): Promise<Result<PendingWorkView>> {
  const parsed = chainSchema.safeParse(chain);
  if (!parsed.success) return err('VALIDATION', 'Chain không hợp lệ.');
  try {
    const role = await currentRole();
    return ok(await countPendingWork(role, await currentActorId(role), parsed.data));
  } catch (error) {
    return toResult(error);
  }
}

export interface TokenInfoView {
  chain: ChainKey;
  tokenSymbol: string;
  projectName: string;
  contractAddress: string | null;
  cap: string;
  remaining: string;
  totalSupply: string;
  undistributed: string;
  circulating: string;
  sellerCode: string;
  spvWallet: string | null;
  issuedAt: string | null;
}

class TokenInfoNotFoundError extends Error {}

const tokenInfoResult = (error: unknown): Result<never> =>
  error instanceof TokenInfoNotFoundError ? err('VALIDATION', error.message) : toResult(error);

export async function getTokenInfo(input: unknown): Promise<Result<TokenInfoView>> {
  const parsed = tokenInfoQuerySchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, tokenSymbol } = parsed.data;
  try {
    assertCan(await currentRole(), 'ops:read');
    return ok(await readTokenInfo(chain, tokenSymbol));
  } catch (error) {
    return tokenInfoResult(error);
  }
}

async function readTokenInfo(chain: ChainKey, tokenSymbol: string): Promise<TokenInfoView> {
  const project = await readStep('project.lookup', () => getProjectStore().findProject({ tokenSymbol, chain }));
  if (!project) {
    throw new TokenInfoNotFoundError(`Chưa có dự án "${tokenSymbol}" trên chuỗi "${chain}".`);
  }
  const spvRead = readStep('rpc.spv', () => getLedger(chain).spvWallet());
  const [metrics, spv] = await Promise.all([
    readSupplyMetrics(chain, project, spvRead),
    spvRead,
  ]);
  return {
    chain,
    tokenSymbol: project.tokenSymbol,
    projectName: project.name,
    contractAddress: project.contractAddress,
    ...metrics,
    sellerCode: SAMPLE_ACCOUNTS.seller,
    spvWallet: spv,
    issuedAt: project.issuedAt,
  };
}

export interface DraftStatsView {
  pendingMint: number;
  pendingBurn: number;
}

export async function getDraftStats(chain: unknown): Promise<Result<DraftStatsView>> {
  const parsed = chainSchema.safeParse(chain);
  if (!parsed.success) return err('VALIDATION', 'Chain không hợp lệ.');
  try {
    const role = await currentRole();
    assertCan(role, 'order:draft');
    const makerId = await currentActorId(role);
    const store = getTokenRequestStore();
    const [pendingMint, pendingBurn] = await Promise.all(
      (['MINT', 'BURN'] as const).map((type) =>
        store.countRequests({ chain: parsed.data, status: 'PENDING', makerId, type }),
      ),
    );
    return ok({ pendingMint, pendingBurn });
  } catch (error) {
    return toResult(error);
  }
}

export interface ApprovalStatsView {
  pending: number;
  approvedToday: number;
  rejectedToday: number;
  history: TokenRequestRecord[];
}

const VIETNAM_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;

export function startOfVietnamDay(now: Date = new Date()): string {
  const local = new Date(now.getTime() + VIETNAM_UTC_OFFSET_MS);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - VIETNAM_UTC_OFFSET_MS).toISOString();
}

const APPROVED_STATUSES: readonly TokenRequestStatus[] = ['EXECUTING', 'COMPLETED', 'FAILED'];

export async function getApprovalStats(chain: unknown): Promise<Result<ApprovalStatsView>> {
  const parsed = chainSchema.safeParse(chain);
  if (!parsed.success) return err('VALIDATION', 'Chain không hợp lệ.');
  try {
    const role = await currentRole();
    assertCan(role, 'order:approve');
    const actorId = await currentActorId(role);
    const decidedFrom = startOfVietnamDay();
    const store = getTokenRequestStore();
    const [work, approved, rejectedToday, history] = await Promise.all([
      countPendingWork(role, actorId, parsed.data),
      Promise.all(
        APPROVED_STATUSES.map((status) =>
          store.countRequests({ chain: parsed.data, status, decidedFrom }),
        ),
      ),
      store.countRequests({ chain: parsed.data, status: 'REJECTED', decidedFrom }),
      store.listRequests({ chain: parsed.data, decided: true, limit: APPROVAL_HISTORY_LIMIT }),
    ]);
    return ok({
      pending: work.approval,
      approvedToday: approved.reduce((sum, n) => sum + n, 0),
      rejectedToday,
      history,
    });
  } catch (error) {
    return toResult(error);
  }
}

export interface TimelineEntry {
  at: string;
  actor: string | null;
  label: string;
  detail: string | null;
}

export interface TokenRequestDetailView {
  request: TokenRequestRecord;
  token: TokenInfoView | null;
  tokenError: string | null;
  selfApprovalReason: string | null;
  canReconcile: boolean;
  approveWarning: ApproveWarning | null;
  custodyLabel: string;
  timeline: TimelineEntry[];
}

const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
const SERVER_CUSTODY_LABEL = 'Khoá ký máy chủ';

export function recordedCustodyLabel(request: Pick<TokenRequestRecord, 'custody' | 'custodyContext' | 'custodyTxId'>): string {
  if (request.custody !== 'FIREBLOCKS' || !request.custodyContext) return SERVER_CUSTODY_LABEL;
  const { vaultId, address } = request.custodyContext;
  return (
    `Fireblocks, vault ${vaultId} (${shortAddress(address)})` +
    (request.custodyTxId ? `; mã Fireblocks ${request.custodyTxId}` : '')
  );
}

async function custodyLabelOf(request: TokenRequestRecord): Promise<string> {
  if (request.status === 'REJECTED') return 'Không thực hiện (đã từ chối)';
  if (request.status !== 'PENDING') return recordedCustodyLabel(request);
  const state = await getCustodyStateForLayout();
  if (state.unreadable) return 'Chưa đọc được';
  const choice = custodyFor(request.chain, state);
  if (choice === 'SERVER') return SERVER_CUSTODY_LABEL;
  if (choice === 'UNRESOLVED') return 'Chưa xác định (bảng chain của Lưu ký Fireblocks sai)';
  const { config } = fireblocksConfig();
  return config
    ? `Fireblocks, vault ${config.vaultId} (${shortAddress(config.vaultAddress)})`
    : 'Fireblocks (thiếu cấu hình; lần duyệt sẽ bị chặn)';
}

export type ApproveWarningKind = 'TOKEN_UNREADABLE' | 'MINT_REMAINING' | 'BURN_FULL_SUPPLY' | 'BURN_UNDISTRIBUTED';

export interface ApproveWarning {
  kind: ApproveWarningKind;
  message: string;
  requested: string | null;
  available: string | null;
}

export function approveWarningOf(
  request: Pick<TokenRequestRecord, 'status' | 'type' | 'amount' | 'burnSource'>,
  token: Pick<TokenInfoView, 'remaining' | 'undistributed' | 'totalSupply'> | null,
): ApproveWarning | null {
  if (request.status !== 'PENDING') return null;
  if (!token) {
    return { kind: 'TOKEN_UNREADABLE', message: 'Không đọc được số liệu token để kiểm tra.', requested: null, available: null };
  }
  const amount = BigInt(request.amount);
  if (request.type === 'MINT') {
    return amount > BigInt(token.remaining)
      ? {
          kind: 'MINT_REMAINING',
          message: 'Không đủ số lượng token còn được phép phát hành.',
          requested: request.amount,
          available: token.remaining,
        }
      : null;
  }
  if (request.burnSource === 'TOTAL_SUPPLY' && amount !== BigInt(token.totalSupply)) {
    return {
      kind: 'BURN_FULL_SUPPLY',
      message: 'Tổng cung đã đổi so với lúc lập yêu cầu huỷ toàn bộ nguồn cung.',
      requested: request.amount,
      available: token.totalSupply,
    };
  }
  if (amount > BigInt(token.undistributed)) {
    return {
      kind: 'BURN_UNDISTRIBUTED',
      message: 'Không đủ số lượng token chưa phân phối còn lại.',
      requested: request.amount,
      available: token.undistributed,
    };
  }
  return null;
}

function timelineOf(request: TokenRequestRecord): TimelineEntry[] {
  const entries: TimelineEntry[] = [
    {
      at: request.createdAt,
      actor: request.makerId,
      label: 'Lập yêu cầu, chờ duyệt',
      detail: request.reason,
    },
  ];
  if (!request.decidedAt) return entries;

  const decided = { at: request.completedAt ?? request.decidedAt, actor: request.checkerId };
  switch (request.status) {
    case 'REJECTED':
      entries.push({ ...decided, label: 'Từ chối', detail: request.rejectReason });
      break;
    case 'COMPLETED':
      entries.push({ ...decided, label: 'Chấp nhận, hoàn tất trên chuỗi', detail: request.txHash });
      break;
    case 'FAILED':
      entries.push({ ...decided, label: 'Chấp nhận, thất bại khi thực hiện', detail: request.failureReason });
      break;
    case 'EXECUTING':
      entries.push({
        ...decided,
        label: 'Chấp nhận, đang xử lý trên chuỗi',
        detail: request.txHash
          ? `Đã gửi giao dịch ${request.txHash}, chưa biết kết cục, cần đối soát.`
          : null,
      });
      break;
    case 'PENDING':
      break;
  }
  return entries;
}

export async function getTokenRequestDetail(
  input: unknown,
): Promise<Result<TokenRequestDetailView>> {
  const parsed = tokenRequestDetailSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  try {
    const role = await currentRole();
    assertCan(role, 'ops:read');
    const request = await getTokenRequestStore().findRequest(parsed.data.requestId);
    if (!request) {
      return err('VALIDATION', `Không có yêu cầu ${parsed.data.requestId}.`);
    }
    if (request.chain !== parsed.data.chain) {
      return err(
        'REQUEST_CHECK',
        `Yêu cầu ${request.id} thuộc chain ${request.chain}, không phải chain đang chọn ${parsed.data.chain}.`,
      );
    }
    const actorId = await currentActorId(role);

    let token: TokenInfoView | null = null;
    let tokenError: string | null = null;
    try {
      token = await readTokenInfo(request.chain, request.tokenSymbol);
    } catch (error) {
      const failed = tokenInfoResult(error);
      tokenError = failed.ok ? null : failed.error;
    }

    return ok({
      request,
      token,
      tokenError,
      selfApprovalReason:
        request.makerId === actorId
          ? `Bạn (${actorId}) đã lập yêu cầu này nên không được duyệt hay từ chối nó, kể cả khi có quyền.`
          : null,
      canReconcile:
        request.status === 'EXECUTING' &&
        (request.txHash !== null || request.custody === 'FIREBLOCKS') &&
        can(role, 'order:approve'),
      approveWarning: approveWarningOf(request, token),
      custodyLabel: await custodyLabelOf(request),
      timeline: timelineOf(request),
    });
  } catch (error) {
    return toResult(error);
  }
}
