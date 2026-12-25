import type { ChainKey } from '@bidv/shared';
import type { StoreKind } from './store.errors';

export interface WalletBindingRecord {
  chain: ChainKey;
  wallet: string;
  actorId: string;
  boundBy: string;
  boundAt: string;
}

export interface BindWalletInput {
  chain: ChainKey;
  wallet: string;
  actorId: string;
  boundBy: string;
}

export interface IWalletBindingStore {
  readonly kind: StoreKind;

  findByWallet(chain: ChainKey, wallet: string): Promise<WalletBindingRecord | null>;

  list(chain: ChainKey, limit: number): Promise<WalletBindingRecord[]>;

  bind(input: BindWalletInput): Promise<{ record: WalletBindingRecord; created: boolean }>;
}
