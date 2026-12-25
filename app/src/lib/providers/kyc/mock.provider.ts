import { normalizeEvmAddress } from '@/lib/ledger/address';
import type { IKycProvider, KycDecision, KycSubject } from './kyc.port';

export function createMockKycProvider(): IKycProvider {
  return {
    name: 'mock-auto-approve',
    isMock: true,

    async verify(subject: KycSubject): Promise<KycDecision> {
      const wallet = normalizeEvmAddress(subject.wallet);

      return {
        approved: true,
        reference: `MOCK-KYC-${wallet.slice(2, 10).toUpperCase()}`,
        provider: 'mock-auto-approve',
        decidedAt: new Date().toISOString(),
      };
    },
  };
}
