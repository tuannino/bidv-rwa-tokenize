import 'server-only';

import { z } from 'zod';
import type { ChainKey, TxResult } from '@bidv/shared';
import { issuePriceConfigKey } from '@/lib/config/issue-price-key';
import { formatAmount } from '@/lib/format';
import { getLedger, receiptTimeoutFor, type ILedgerPort } from '@/lib/ledger';
import { assertCan, can } from '@/lib/rbac';
import { assertCanConfigure, isConfigRole } from '@/lib/rbac/config-role';
import { currentRole } from '@/lib/rbac/session';
import {
  getConfigStore,
  getOrderStore,
  getProjectStore,
  getStore,
  type ConfigHistoryRecord,
  type OrderStatus,
} from '@/lib/store';
import { readIssuePriceVnd, readPriceChangeThreshold } from '@/lib/store/config-values';
import { toResult } from './authorize';
import { settlesAtOnChainPrice } from './issue-price';
import { remainingIssuanceCap } from './issuance.service';
import { err, ok, type Result } from './result';
import { chainSchema } from './schemas';

const priceSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, 'Giá phải là số nguyên không dấu, đơn vị VNDB.')
  .transform((value) => BigInt(value))
  .refine((value) => value > 0n, 'Giá phải lớn hơn 0.');

const setIssuePriceSchema = z.object({
  chain: chainSchema,
  priceVnd: priceSchema,
  reason: z
    .string({ error: 'Phải nêu lý do đổi giá.' })
    .trim()
    .min(5, 'Lý do đổi giá tối thiểu 5 ký tự.')
    .max(200, 'Lý do đổi giá tối đa 200 ký tự.'),
  confirmLargeChange: z.coerce.boolean().default(false),
});
export type SetIssuePriceInput = z.input<typeof setIssuePriceSchema>;

export interface IssuePriceView {
  priceVnd: string;
  configuredPriceVnd: string;
  warning: string | null;
  onChain: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
  configured: boolean;
  chain: ChainKey;
}

export interface SetIssuePriceView extends IssuePriceView {
  previousPriceVnd: string;
  chain: ChainKey;
  txHash: string;
}

export async function getIssuePrice(chain: ChainKey): Promise<IssuePriceView> {
  const row = await getConfigStore().getConfig(issuePriceConfigKey(chain));
  const configuredPrice = row ? BigInt(row.value) : await readIssuePriceVnd(chain);
  const onChainPrice = settlesAtOnChainPrice(chain)
    ? await getLedger(chain).quotePurchase(1n)
    : null;
  const effectivePrice = onChainPrice ?? configuredPrice;
  const warning =
    onChainPrice !== null && onChainPrice !== configuredPrice
      ? 'giá trên hợp đồng khác giá đã cấu hình'
      : null;
  if (!row) {
    return {
      priceVnd: effectivePrice.toString(),
      configuredPriceVnd: configuredPrice.toString(),
      warning,
      onChain: onChainPrice !== null,
      updatedBy: null,
      updatedAt: null,
      configured: false,
      chain,
    };
  }
  return {
    priceVnd: effectivePrice.toString(),
    configuredPriceVnd: configuredPrice.toString(),
    warning,
    onChain: onChainPrice !== null,
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt,
    configured: true,
    chain,
  };
}

export async function setIssuePrice(input: unknown): Promise<Result<SetIssuePriceView>> {
  const parsed = setIssuePriceSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, priceVnd, reason, confirmLargeChange } = parsed.data;
  const configKey = issuePriceConfigKey(chain);

  const role = await currentRole();
  const store = getStore();

  try {
    assertCanConfigure(role);
  } catch (error) {
    await store.appendAudit({
      actorRole: role,
      action: 'treasury:manage',
      target: configKey,
      outcome: 'DENIED',
      detail: error instanceof Error ? error.message : null,
      chain,
    });
    return toResult(error);
  }

  await store.appendAudit({
    actorRole: role,
    action: 'treasury:manage',
    target: configKey,
    outcome: 'ALLOWED',
    detail: null,
    chain,
  });

  try {
    const inFlight = await countInFlightOrders(chain);
    const inFlightTotal = inFlight.PLACED + inFlight.CHECKING + inFlight.EXECUTING;
    if (inFlightTotal > 0) {
      const detail =
        `còn ${inFlightTotal} lệnh đang xử lý trên chain ${chain} ` +
        `(Đã đặt ${inFlight.PLACED}, Đang kiểm tra ${inFlight.CHECKING}, Đang quyết toán ${inFlight.EXECUTING})`;
      await store.appendAudit({
        actorRole: role,
        action: 'treasury:manage',
        target: configKey,
        outcome: 'FAILURE',
        detail: `Đổi giá bị chặn: ${detail}.`,
        chain,
      });
      return err(
        'REQUEST_STATE',
        `Chưa đổi được giá: ${detail}. Lệnh đã chốt theo giá cũ sẽ bị hợp đồng từ chối nếu đổi ` +
          'giá lúc này. Xử lý các lệnh đó ở màn Giao dịch (/transactions) trước rồi đổi giá.',
      );
    }

    const previous = await readIssuePriceVnd(chain);
    const threshold = await readPriceChangeThreshold();

    if (!confirmLargeChange && exceedsThreshold(previous, priceVnd, threshold)) {
      const message =
        `Giá mới ${formatAmount(priceVnd)} VNDB lệch quá ${threshold} lần so với giá đang có hiệu lực ` +
        `${formatAmount(previous)} VNDB. Kiểm lại số chữ số; nếu đúng ý thì gửi lại kèm xác nhận đổi giá lớn.`;
      return err('VALIDATION', message, { confirmLargeChange: [message] });
    }

    const ledger = getLedger(chain);

    const tx = await ledger.setPurchasePrice(priceVnd);
    const receipt = await settle(ledger, chain, tx);
    if (receipt.status !== 'CONFIRMED') {
      const pending = receipt.status === 'PENDING';
      await store.appendAudit({
        actorRole: role,
        action: 'treasury:manage',
        target: configKey,
        outcome: 'FAILURE',
        detail: pending
          ? `Đổi giá ${formatAmount(previous)} thành ${formatAmount(priceVnd)} VNDB: đã gửi, chưa có xác nhận; tx ${tx.txHash}`
          : `Đổi giá ${formatAmount(previous)} thành ${formatAmount(priceVnd)} VNDB bị chuỗi từ chối; tx ${tx.txHash}` +
            (receipt.reason ? `; ${receipt.reason}` : ''),
        chain,
      });
      return err(
        'LEDGER',
        pending
          ? 'Giao dịch đổi giá đã gửi nhưng chưa có xác nhận. Nếu chuỗi xác nhận sau, màn sẽ hiện ' +
              'cảnh báo lệch giá; khi đó đặt lại cùng giá để ghi nhận.'
          : `Chuỗi từ chối giao dịch đổi giá (tx ${tx.txHash})${receipt.reason ? `: ${receipt.reason}` : ''}. ` +
              'Giá chưa đổi.',
      );
    }

    let saved;
    try {
      saved = await getConfigStore().setConfig({
        key: configKey,
        value: priceVnd.toString(),
        type: 'bigint',
        changedBy: role,
        reason: `${reason}; tx ${tx.txHash}`,
      });
    } catch (dbError) {
      let rollbackNote = `Đã hoàn nguyên giá trên ledger về ${formatAmount(previous)} VNDB.`;
      try {
        const rollback = await settle(ledger, chain, await ledger.setPurchasePrice(previous));
        if (rollback.status !== 'CONFIRMED') {
          rollbackNote =
            `⚠️ Giao dịch hoàn nguyên giá về ${formatAmount(previous)} VNDB (tx ${rollback.txHash}) ` +
            `${rollback.status === 'PENDING' ? 'chưa có xác nhận' : 'bị chuỗi từ chối'}: ledger có thể ` +
            `đang là ${formatAmount(priceVnd)} VNDB còn cơ sở dữ liệu vẫn là ${formatAmount(previous)} VNDB. Kiểm lại và đặt lại thủ công.`;
        }
      } catch (rollbackError) {
        rollbackNote =
          `⚠️ KHÔNG hoàn nguyên được giá trên ledger: ledger đang là ${formatAmount(priceVnd)} VNDB còn cơ sở ` +
          `dữ liệu vẫn là ${formatAmount(previous)} VNDB. Phải đặt lại thủ công. ` +
          `Lý do hoàn nguyên thất bại: ${rollbackError instanceof Error ? rollbackError.message : 'không rõ'}`;
      }

      await store.appendAudit({
        actorRole: role,
        action: 'treasury:manage',
        target: configKey,
        outcome: 'FAILURE',
        detail: `Ghi giá ${priceVnd} vào cơ sở dữ liệu thất bại. ${rollbackNote}`,
        chain,
      });

      return err(
        'UNKNOWN',
        `Không ghi được giá mới vào cơ sở dữ liệu nên giá chưa đổi. ${rollbackNote} ` +
          `Nguyên nhân: ${dbError instanceof Error ? dbError.message : 'không rõ'}`,
      );
    }

    await store.appendAudit({
      actorRole: role,
      action: 'treasury:manage',
      target: configKey,
      outcome: 'SUCCESS',
      detail: `Giá phát hành ${formatAmount(previous)} thành ${formatAmount(priceVnd)} VNDB; tx ${tx.txHash}; lý do: ${reason}`,
      chain,
    });

    return ok({
      priceVnd: saved.value,
      configuredPriceVnd: saved.value,
      warning: null,
      onChain: settlesAtOnChainPrice(chain),
      previousPriceVnd: previous.toString(),
      updatedBy: saved.updatedBy,
      updatedAt: saved.updatedAt,
      configured: true,
      chain,
      txHash: tx.txHash,
    });
  } catch (error) {
    return toResult(error);
  }
}

const IN_FLIGHT_STATUSES = ['PLACED', 'CHECKING', 'EXECUTING'] as const satisfies readonly OrderStatus[];
type InFlightCounts = Record<(typeof IN_FLIGHT_STATUSES)[number], number>;

export async function countInFlightOrders(chain: ChainKey): Promise<InFlightCounts> {
  const orders = getOrderStore();
  const counts = await Promise.all(IN_FLIGHT_STATUSES.map((status) => orders.countOrders({ chain, status })));
  return { PLACED: counts[0], CHECKING: counts[1], EXECUTING: counts[2] };
}

async function settle(ledger: ILedgerPort, chain: ChainKey, tx: TxResult): Promise<TxResult> {
  try {
    return await ledger.waitReceipt(tx.txHash, receiptTimeoutFor(chain));
  } catch {
    return { txHash: tx.txHash, status: 'PENDING' };
  }
}

function exceedsThreshold(previous: bigint, next: bigint, threshold: number): boolean {
  const SCALE = 1000n;
  const scaled = BigInt(Math.round(threshold * 1000));

  if (next * SCALE > previous * scaled) return true;
  if (next * scaled < previous * SCALE) return true;
  return false;
}

export interface PriceHistoryRow {
  changedAt: string;
  changedBy: ConfigHistoryRecord['changedBy'];
  oldValue: string | null;
  newValue: string;
  reason: string | null;
  txHash: string | null;
}

export interface IssuanceOverview {
  tokenSymbol: string;
  cap: string;
  supply: string;
  remaining: string;
  overCap: boolean;
  issuedAt: string | null;
  spvWallet: string | null;
}

export interface PriceConfigOverview {
  chain: ChainKey;
  price: Result<IssuePriceView>;
  thresholdTimes: number;
  canEdit: boolean;
  issuance: Result<IssuanceOverview | null>;
  history: PriceHistoryRow[];
  inFlightOrders: InFlightCounts;
}

const PRICE_HISTORY_LIMIT = 20;
const TX_SUFFIX = /;\s*tx\s+(0x[0-9a-fA-F]+)\s*$/;

export function splitHistoryReason(reason: string | null): { reason: string | null; txHash: string | null } {
  if (!reason) return { reason, txHash: null };
  const match = TX_SUFFIX.exec(reason);
  if (!match) return { reason, txHash: null };
  return { reason: reason.slice(0, match.index).trim() || null, txHash: match[1] };
}

async function partOf<T>(run: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await run());
  } catch (error) {
    return toResult(error);
  }
}

async function readIssuanceOverview(chain: ChainKey): Promise<IssuanceOverview | null> {
  const [project] = await getProjectStore().listProjects({ chain });
  if (!project) return null;
  const [{ cap, supply, remaining }, spvWallet] = await Promise.all([
    remainingIssuanceCap(chain, project),
    getLedger(chain).spvWallet(),
  ]);
  return {
    tokenSymbol: project.tokenSymbol,
    cap: cap.toString(),
    supply: supply.toString(),
    remaining: remaining.toString(),
    overCap: supply > cap,
    issuedAt: project.issuedAt,
    spvWallet,
  };
}

const priceConfigOverviewSchema = z.object({ chain: chainSchema });

export async function getPriceConfigOverview(input: unknown): Promise<Result<PriceConfigOverview>> {
  const parsed = priceConfigOverviewSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  try {
    const role = await currentRole();
    assertCan(role, 'ops:read');
    const key = issuePriceConfigKey(parsed.data.chain);

    const [price, thresholdTimes, issuance, history, inFlightOrders] = await Promise.all([
      partOf(() => getIssuePrice(parsed.data.chain)),
      readPriceChangeThreshold(),
      partOf(() => readIssuanceOverview(parsed.data.chain)),
      getConfigStore().listConfigHistory({ key, limit: PRICE_HISTORY_LIMIT }),
      countInFlightOrders(parsed.data.chain),
    ]);

    return ok({
      chain: parsed.data.chain,
      price,
      thresholdTimes,
      canEdit: can(role, 'treasury:manage') && isConfigRole(role),
      issuance,
      history: history.map((row) => ({
        changedAt: row.changedAt,
        changedBy: row.changedBy,
        oldValue: row.oldValue,
        newValue: row.newValue,
        ...splitHistoryReason(row.reason),
      })),
      inFlightOrders,
    });
  } catch (error) {
    return toResult(error);
  }
}
