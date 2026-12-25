import 'server-only';

import { z } from 'zod';
import { assertCan, can } from '@/lib/rbac';
import { currentRole } from '@/lib/rbac/session';
import { getOrderStore, getProjectStore, ORDER_STATUSES } from '@/lib/store';
import { ORDER_SIDES } from '@/lib/store/order.store.port';
import { toResult } from './authorize';
import { readSupplyMetrics, type SupplyMetrics } from './issuance.service';
import { orderCreatedRange, toOrderView, type OrderView } from './purchase.service';
import { err, ok, type Result } from './result';
import type { SettlementStepView } from './settlement-steps';
import { getOrderDetail, type OrderDetailView } from './trade.service';
import { chainSchema, walletSchema } from './schemas';

const opsOrdersSchema = z.object({
  chain: chainSchema,
  q: z.string().trim().max(100).optional(),
  investorWallet: walletSchema.optional(),
  side: z.enum(ORDER_SIDES).optional(),
  status: z.enum(ORDER_STATUSES).optional(),
  fromDate: z.iso.date().optional(),
  toDate: z.iso.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export interface OpsOrderPage {
  rows: OpsOrderRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  investors: string[];
  mayExecute: boolean;
  supply: SupplyMetrics | null;
}

export interface OpsOrderRow extends OrderView {
  currentStep: SettlementStepView;
  canExecute: boolean;
  intervention: 'CONTINUE' | 'RECONCILE' | 'MANUAL_RECONCILIATION' | null;
}

function interventionOf(
  order: OrderView,
): OpsOrderRow['intervention'] {
  if (order.status === 'CHECKING') return 'CONTINUE';
  if (order.status === 'EXECUTING' && order.txHash) return 'RECONCILE';
  if (order.status === 'EXECUTING') return 'MANUAL_RECONCILIATION';
  return null;
}

function currentStepOf(order: OrderView): SettlementStepView {
  return (
    order.steps.find((step) => step.state === 'current' || step.state === 'failed') ??
    [...order.steps].reverse().find((step) => step.state === 'done') ??
    order.steps[0]!
  );
}

export async function listOpsOrders(input: unknown): Promise<Result<OpsOrderPage>> {
  const parsed = opsOrdersSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, q, investorWallet, side, status, fromDate, toDate, page, pageSize } = parsed.data;

  try {
    const role = await currentRole();
    assertCan(role, 'ops:read');
    assertCan(role, 'order:read');
    assertCan(role, 'order:read:all');

    const filters = {
      chain,
      investorWallet,
      side,
      status,
      search: q,
      ...orderCreatedRange(fromDate, toDate),
    };
    const orderStore = getOrderStore();
    const [total, investors, projects] = await Promise.all([
      orderStore.countOrders(filters),
      orderStore.listOrderInvestors({ chain }),
      getProjectStore().listProjects({ chain }),
    ]);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const selectedPage = Math.min(page, totalPages);
    const mayExecute = can(role, 'order:execute');
    const [records, supply] = await Promise.all([
      orderStore.listOrders({
        ...filters,
        limit: pageSize,
        offset: (selectedPage - 1) * pageSize,
      }),
      projects[0]
        ? readSupplyMetrics(chain, projects[0]).catch(() => null)
        : Promise.resolve<SupplyMetrics | null>(null),
    ]);

    return ok({
      rows: records.map((record) => {
        const order = toOrderView(record);
        const intervention = interventionOf(order);
        return {
          ...order,
          currentStep: currentStepOf(order),
          canExecute:
            mayExecute && (intervention === 'CONTINUE' || intervention === 'RECONCILE'),
          intervention,
        };
      }),
      total,
      page: selectedPage,
      pageSize,
      totalPages,
      investors,
      mayExecute,
      supply,
    });
  } catch (error) {
    return toResult(error);
  }
}

export async function getOpsOrderDetail(input: unknown): Promise<Result<OrderDetailView>> {
  try {
    assertCan(await currentRole(), 'ops:read');
    return await getOrderDetail(input);
  } catch (error) {
    return toResult(error);
  }
}
