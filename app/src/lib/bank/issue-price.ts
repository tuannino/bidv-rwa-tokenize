import 'server-only';

import { findContractAddress, type ChainKey } from '@bidv/shared';
import { getLedger } from '@/lib/ledger';
import { readIssuePriceVnd } from '@/lib/store/config-values';

export function settlesAtOnChainPrice(chain: ChainKey): boolean {
  return Boolean(findContractAddress(chain, 'OrderSettlement'));
}

export async function readEffectiveIssuePrice(
  chain: ChainKey,
  quoted?: bigint | Promise<bigint>,
): Promise<bigint> {
  if (!settlesAtOnChainPrice(chain)) return readIssuePriceVnd(chain);
  return quoted ?? getLedger(chain).quotePurchase(1n);
}
