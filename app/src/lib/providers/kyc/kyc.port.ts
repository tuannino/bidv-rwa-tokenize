export interface KycSubject {
  wallet: string;
  fullName?: string;
  nationalId?: string;
}

export interface KycDecision {
  approved: boolean;
  reference: string;
  reason?: string;
  provider: string;
  decidedAt: string;
}

export interface IKycProvider {
  readonly name: string;
  readonly isMock: boolean;
  verify(subject: KycSubject): Promise<KycDecision>;
}

export class KycProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KycProviderError';
  }
}
