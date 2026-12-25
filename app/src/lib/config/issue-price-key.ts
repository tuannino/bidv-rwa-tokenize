import type { ChainKey } from '@bidv/shared';
import { CONFIG_KEYS } from './issue-terms';

export const issuePriceConfigKey = (chain: ChainKey): string =>
  `${CONFIG_KEYS.issuePriceVnd}.${chain}`;
