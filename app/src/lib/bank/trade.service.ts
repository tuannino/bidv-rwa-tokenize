import 'server-only';

import { z } from 'zod';
import type { ChainKey } from '@bidv/shared';
import { serverEnv } from '@/lib/config/env';
import { getLedger, LedgerNotImplementedError, type ILedgerPort } from '@/lib/ledger';
import { assertCan, can, type Role } from '@/lib/rbac';
import { currentActorId, currentRole } from '@/lib/rbac/session';
import { getProjectStore, getStore } from '@/lib/store';
import { readTokenTerms, type TokenTerms } from '@/lib/store/config-values';
import { readEffectiveIssuePrice } from './issue-price';
import { formatAmount } from '@/lib/format';
import type { OrderSide } from '@/lib/store/order.store.port';
import type { AuditRecord } from '@/lib/store';
import type { ProjectRecord, ProjectStatus } from '@/lib/store/project.store.port';
import { toResult } from './authorize';
import { readSupplyMetrics } from './issuance.service';
import { listOrders, previewPurchase, type OrderView, type PurchasePreviewView } from './purchase.service';
import { err, ok, type Result } from './result';
import { chainSchema, previewPurchaseSchema, walletSchema } from './schemas';
import type { CustomerAccountProfile } from './account-profile.service';
import { holdsOwnWallet, resolveWalletOwner } from './wallet-owner';
import { readRecallPhase } from './recall.service';
import { tradingBlocked, type RecallPhaseKind } from './recall-phase';

const tradeContextSchema = z.object({
  chain: chainSchema,
  wallet: walletSchema,
});

export interface InvestorTokenInfo {
  tokenSymbol: string;
  projectName: string;
  cap: string;
  issuePriceVnd: string;
  tokenStatus: ProjectStatus;
  tradingOpen: boolean;
  undistributed: string;
  terms: TokenTerms;
}

export interface QuantityCap {
  max: string;
  reason: string;
}

export interface TradeContextView {
  chain: ChainKey;
  wallet: string;
  tokens: Array<{ tokenSymbol: string; projectName: string }>;
  token: InvestorTokenInfo | null;
  walletBound: boolean;
  sellEnabled: boolean;
  balances: {
    wpt: string;
    vndb: string;
  } | null;
  priceVnd: string;
  caps: Record<OrderSide, QuantityCap>;
  tradeBlock: {
    phase: RecallPhaseKind;
    settlementMode: boolean | null;
    maturityDate: string | null;
    recallFrom: string | null;
  } | null;
}

function quantityCaps(
  vndb: bigint,
  price: bigint,
  undistributed: bigint,
  held: bigint,
): Record<OrderSide, QuantityCap> {
  const affordable = price > 0n ? vndb / price : 0n;
  const buyMax = affordable < undistributed ? affordable : undistributed;
  const n = formatAmount;
  const buyReason =
    affordable <= undistributed
      ? `Tối đa ${n(buyMax)} token: số dư ${n(vndb)} VNDB chia cho giá ${n(price)} VNDB.`
      : `Tối đa ${n(buyMax)} token: số chưa phân phối của người bán chỉ còn ${n(undistributed)}.`;
  return {
    BUY: { max: buyMax.toString(), reason: buyReason },
    SELL: { max: held.toString(), reason: `Tối đa ${n(held)} token: số token ví đang giữ.` },
  };
}

async function isSessionWallet(role: Role, chain: ChainKey, wallet: string): Promise<boolean> {
  if (!holdsOwnWallet(role)) return true;
  const owner = await resolveWalletOwner(chain, wallet);
  return owner?.actorId === (await currentActorId(role));
}

export async function getTradeContext(input: unknown): Promise<Result<TradeContextView>> {
  const parsed = tradeContextSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, wallet } = parsed.data;

  try {
    const role = await currentRole();
    assertCan(role, 'order:place');
    const walletBound = await isSessionWallet(role, chain, wallet);

    const ledger = getLedger(chain);
    const quoted = ledger.quotePurchase(1n);
    const [projects, held, vndb, price, issuePrice, terms, settling, recallPhase] = await Promise.all([
      getProjectStore().listProjects({ chain }),
      walletBound ? ledger.balanceOf(wallet) : null,
      walletBound ? ledger.paymentBalanceOf(wallet) : null,
      quoted,
      readEffectiveIssuePrice(chain, quoted),
      readTokenTerms(),
      settlementModeOrUnknown(ledger),
      readRecallPhase(chain),
    ]);

    const block = tradingBlocked(recallPhase, settling);

    const project = projects[0] ?? null;
    const token = project ? await tokenInfoOf(chain, project, issuePrice, terms, !block.blocked) : null;
    const undistributed = token ? BigInt(token.undistributed) : 0n;

    return ok({
      chain,
      wallet,
      tokens: projects.map((p) => ({ tokenSymbol: p.tokenSymbol, projectName: p.name })),
      token,
      walletBound,
      sellEnabled: serverEnv().enableInvestorSell,
      balances: held !== null && vndb !== null ? { wpt: held.toString(), vndb: vndb.toString() } : null,
      priceVnd: price.toString(),
      caps: quantityCaps(vndb ?? 0n, price, undistributed, held ?? 0n),
      tradeBlock: block.blocked
        ? {
            phase: recallPhase.kind,
            settlementMode: settling,
            maturityDate: recallPhase.maturityDate,
            recallFrom: recallPhase.recallFrom,
          }
        : null,
    });
  } catch (error) {
    return toResult(error);
  }
}

async function tokenInfoOf(
  chain: ChainKey,
  project: ProjectRecord,
  issuePrice: bigint,
  terms: TokenTerms,
  tradingOpen: boolean,
): Promise<InvestorTokenInfo> {
  const metrics = await readSupplyMetrics(chain, project);
  return {
    tokenSymbol: project.tokenSymbol,
    projectName: project.name,
    cap: metrics.cap,
    issuePriceVnd: issuePrice.toString(),
    tokenStatus: project.status,
    tradingOpen,
    undistributed: metrics.undistributed,
    terms,
  };
}

export const TRADE_CONDITION_KEYS = ['account', 'identity', 'wallet', 'token', 'risk'] as const;
export type TradeConditionKey = (typeof TRADE_CONDITION_KEYS)[number];

export interface TradeCondition {
  key: TradeConditionKey;
  label: string;
  passed: boolean;
  detail: string;
  howToFix: string | null;
}

export interface TradePreviewView {
  side: OrderSide;
  wptAmount: string;
  vndAmount: string;
  conditions: TradeCondition[];
  canConfirm: boolean;
}

const LABELS: Record<TradeConditionKey, string> = {
  account: 'Tài khoản',
  identity: 'Định danh',
  wallet: 'Ví',
  token: 'Token được phép giao dịch',
  risk: 'Rủi ro',
};

const condition = (
  key: TradeConditionKey,
  passed: boolean,
  detail: string,
  howToFix: string | null = null,
): TradeCondition => ({ key, label: LABELS[key], passed, detail, howToFix: passed ? null : howToFix });

const RISK_LABELS: Record<CustomerAccountProfile['riskRating'], string> = {
  LOW: 'Thấp',
  MEDIUM: 'Trung bình',
  HIGH: 'Cao',
};

function riskCondition(
  profile: CustomerAccountProfile | null,
  preview: PurchasePreviewView,
): TradeCondition {
  if (!profile) {
    return condition(
      'risk',
      false,
      'Không tìm thấy hồ sơ rủi ro của ví trong tài khoản đang đăng nhập.',
      'Liên hệ ngân hàng để liên kết ví với hồ sơ nhà đầu tư.',
    );
  }
  if (profile.amlStatus !== 'CLEARED') {
    return condition(
      'risk',
      false,
      'Hồ sơ phòng chống rửa tiền đang cần rà soát.',
      'Hoàn tất rà soát phòng chống rửa tiền tại ngân hàng.',
    );
  }
  if (profile.riskRating === 'HIGH') {
    return condition(
      'risk',
      false,
      'Hồ sơ đang được xếp hạng rủi ro cao.',
      'Liên hệ ngân hàng để đánh giá lại hồ sơ rủi ro.',
    );
  }

  const failed = preview.checks.find((check) => !check.ok);
  if (!failed || failed.ok) {
    return condition(
      'risk',
      true,
      `Hồ sơ rủi ro ${RISK_LABELS[profile.riskRating].toLowerCase()}, AML đạt; ` +
        `đồng thời đạt ${preview.checks.length} phép kiểm số dư và thanh khoản của lệnh ${preview.side === 'BUY' ? 'mua' : 'bán'}.`,
    );
  }
  return condition('risk', false, failed.reason, failed.howToFix);
}

export async function previewTrade(input: unknown): Promise<Result<TradePreviewView>> {
  const parsed = previewPurchaseSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, investorWallet, side } = parsed.data;

  try {
    const preview = await previewPurchase(input);
    if (!preview.ok) return preview;

    const ledger = getLedger(chain);
    const role = await currentRole();
    const actorId = await currentActorId(role);
    const investorProfile = await resolveWalletOwner(chain, investorWallet);
    const profileBelongsToSession = investorProfile?.actorId === actorId;
    const [whitelisted, frozen, settling, spv, projects] = await Promise.all([
      ledger.isWhitelisted(investorWallet),
      ledger.isFrozen(investorWallet),
      settlementModeOrUnknown(ledger),
      ledger.spvWallet(),
      getProjectStore().listProjects({ chain }),
    ]);
    const project = projects[0] ?? null;

    const conditions: TradeCondition[] = [
      condition(
        'account',
        can(role, 'order:place'),
        'Tài khoản Nhà đầu tư có quyền đặt lệnh mua và bán.',
        'Chỉ tài khoản Nhà đầu tư đặt được lệnh.',
      ),
      condition(
        'identity',
        profileBelongsToSession && investorProfile?.identityStatus === 'APPROVED' && whitelisted,
        !profileBelongsToSession || investorProfile?.identityStatus !== 'APPROVED'
            ? 'Hồ sơ nhà đầu tư chưa hoàn tất định danh (KYC).'
            : whitelisted
              ? `Hồ sơ đã định danh và ví ${investorWallet} nằm trong danh sách được phép.`
              : `Hồ sơ đã định danh nhưng ví ${investorWallet} chưa nằm trong danh sách được phép.`,
        'Hoàn tất định danh tại ngân hàng để ví được đưa vào danh sách được phép.',
      ),
      condition(
        'wallet',
        !frozen,
        frozen ? `Ví ${investorWallet} đang bị đóng băng.` : `Ví ${investorWallet} không bị đóng băng.`,
        'Liên hệ ngân hàng để xử lý trạng thái đóng băng của ví.',
      ),
      tokenCondition(project, spv, settling),
      riskCondition(profileBelongsToSession ? investorProfile : null, preview.data),
    ];

    return ok({
      side,
      wptAmount: preview.data.wptAmount,
      vndAmount: preview.data.vndAmount,
      conditions,
      canConfirm: conditions.every((c) => c.passed),
    });
  } catch (error) {
    return toResult(error);
  }
}

async function settlementModeOrUnknown(ledger: ILedgerPort): Promise<boolean | null> {
  try {
    return await ledger.isSettlementMode();
  } catch (error) {
    if (error instanceof LedgerNotImplementedError) return null;
    throw error;
  }
}

function tokenCondition(
  project: ProjectRecord | null,
  spv: string | null,
  settling: boolean | null,
): TradeCondition {
  if (!project) {
    return condition('token', false, 'Chuỗi này chưa có dự án nào được token hoá.', 'Chọn chuỗi có dự án đang mở bán.');
  }
  if (!spv || project.status === 'DRAFT') {
    return condition(
      'token',
      false,
      `${project.tokenSymbol} chưa phát hành nên chưa giao dịch được.`,
      'Chờ ngân hàng phát hành token.',
    );
  }
  if (project.status === 'CLOSED' || settling) {
    return condition(
      'token',
      false,
      `${project.tokenSymbol} đang ở giai đoạn tất toán hoặc đã đóng: giao dịch thông thường tạm dừng.`,
      'Theo dõi thông báo tất toán của ngân hàng.',
    );
  }
  if (settling === null) {
    return condition(
      'token',
      true,
      `${project.tokenSymbol} đã phát hành và đang mở giao dịch. Chuỗi này chưa có cờ tất toán trên ` +
        'hợp đồng (chờ SC-04), nên trạng thái tất toán dựa vào trạng thái dự án.',
    );
  }
  return condition('token', true, `${project.tokenSymbol} đã phát hành và đang mở giao dịch.`);
}

const orderDetailSchema = z.object({
  chain: chainSchema,
  investorWallet: walletSchema.optional(),
  orderId: z.string().trim().pipe(z.uuid('Mã lệnh phải là UUID.')),
});

export interface OrderAuditEntry {
  at: string;
  action: string;
  actorRole: string;
  outcome: AuditRecord['outcome'];
  detail: string | null;
}

export interface OrderDetailView {
  order: OrderView;
  audit: OrderAuditEntry[];
}

const AUDIT_SCAN_LIMIT = 500;

export async function getOrderDetail(input: unknown): Promise<Result<OrderDetailView>> {
  const parsed = orderDetailSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, investorWallet, orderId } = parsed.data;

  try {
    const listed = await listOrders({ chain, investorWallet, orderId });
    if (!listed.ok) return listed;
    const order = listed.data[0];
    if (!order) return err('ORDER_STATE', `Không tìm thấy lệnh ${orderId} trong phạm vi được xem.`);

    const audit = (await getStore().listAudit({ limit: AUDIT_SCAN_LIMIT }))
      .filter((entry) => entry.detail?.includes(orderId))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((entry) => ({
        at: entry.createdAt,
        action: entry.action,
        actorRole: entry.actorRole,
        outcome: entry.outcome,
        detail: entry.detail,
      }));

    return ok({ order, audit });
  } catch (error) {
    return toResult(error);
  }
}
