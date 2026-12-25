import type { Account, Hex } from 'viem';

export type SignerKind = 'server' | 'wallet' | 'fireblocks';

export interface ISigner {
  readonly kind: SignerKind;
  getAddress(): Promise<Hex | null>;
  getAccount(): Promise<Account>;
}

export class SignerUnavailableError extends Error {
  readonly kind: SignerKind;
  constructor(kind: SignerKind, message: string) {
    super(message);
    this.name = 'SignerUnavailableError';
    this.kind = kind;
  }
}
