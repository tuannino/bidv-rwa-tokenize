import 'server-only';

import { z } from 'zod';
import type { ChainKey } from '@bidv/shared';
import {
  fireblocksChainScope,
  fireblocksConfig,
  type FireblocksChainScope,
} from '@/lib/custody/fireblocks-config';
import { getConfigStore, getStore } from '@/lib/store';
import { authorize, toResult } from './authorize';
import { err, ok, type Result } from './result';

export const CUSTODY_CONFIG_KEY = 'custody.fireblocks.enabled';

export interface CustodyState {
  enabled: boolean;
  configured: boolean;
  configError: string | null;
  scope: FireblocksChainScope;
}

export interface CustodyLayoutState extends CustodyState {
  unreadable: boolean;
}

export type CustodyChoice = 'SERVER' | 'FIREBLOCKS' | 'UNRESOLVED';

function stateWith(enabled: boolean): CustodyState {
  const { config, reason } = fireblocksConfig();
  return {
    enabled,
    configured: config !== null,
    configError: config ? null : reason,
    scope: fireblocksChainScope(),
  };
}

export async function getCustodyState(): Promise<CustodyState> {
  const record = await getConfigStore().getConfig(CUSTODY_CONFIG_KEY);
  return stateWith(record?.value === 'true');
}

export async function getCustodyStateForLayout(): Promise<CustodyLayoutState> {
  try {
    return { ...(await getCustodyState()), unreadable: false };
  } catch (error) {
    console.error('[custody] Không đọc được trạng thái Lưu ký Fireblocks:', error instanceof Error ? error.name : 'Error');
    return { ...stateWith(false), unreadable: true };
  }
}

export function custodyFor(chain: ChainKey, state: Pick<CustodyState, 'enabled' | 'scope'>): CustodyChoice {
  if (!state.enabled) return 'SERVER';
  if (!state.scope.ok) return 'UNRESOLVED';
  return state.scope.chainAssets[chain] !== undefined ? 'FIREBLOCKS' : 'SERVER';
}

const setCustodySchema = z.object({
  enabled: z.boolean(),
  reason: z.string().trim().max(500).optional(),
});

const label = (enabled: boolean) => (enabled ? 'bật' : 'tắt');

export async function setFireblocksCustody(input: unknown): Promise<Result<CustodyState>> {
  const parsed = setCustodySchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { enabled, reason } = parsed.data;
  try {
    const role = await authorize('custody:toggle', CUSTODY_CONFIG_KEY, null);
    const before = await getCustodyState();
    if (enabled && !before.configured) {
      return err('VALIDATION', 'Chưa cấu hình Fireblocks (khoá API, vault); không bật được.');
    }
    await getConfigStore().setConfig({
      key: CUSTODY_CONFIG_KEY,
      value: String(enabled),
      type: 'boolean',
      changedBy: role,
      reason: reason || null,
    });
    await getStore().appendAudit({
      actorRole: role,
      action: 'custody:toggle',
      target: CUSTODY_CONFIG_KEY,
      outcome: 'SUCCESS',
      detail: `Lưu ký Fireblocks: ${label(before.enabled)} sang ${label(enabled)}${reason ? ` (${reason})` : ''}`,
      chain: null,
    });
    return ok({ ...before, enabled });
  } catch (error) {
    return toResult(error);
  }
}
