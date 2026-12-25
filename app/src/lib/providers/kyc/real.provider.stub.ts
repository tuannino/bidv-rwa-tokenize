import { KycProviderError, type IKycProvider, type KycDecision } from './kyc.port';

export function createRealKycProvider(): IKycProvider {
  return {
    name: 'real-not-implemented',
    isMock: false,

    async verify(): Promise<KycDecision> {
      throw new KycProviderError(
        'KYC provider thật chưa hiện thực (Phase 4). Đặt USE_MOCK_KYC=true để dùng bản mock.',
      );
    },
  };
}
