import type { ChainKey } from '@bidv/shared';
import { getWalletBindingStore } from '@/lib/store';

export async function bindWalletForTest(chain: ChainKey, wallet: string, actorId: string, boundBy = 'TEST'): Promise<void> {
  await getWalletBindingStore().bind({ chain, wallet, actorId, boundBy });
}
