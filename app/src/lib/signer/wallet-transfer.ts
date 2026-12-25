import { createWalletClient, custom, type EIP1193Provider, type Hex } from 'viem';
import { SignerUnavailableError } from './signer.port';
import { createWalletSigner } from './wallet.signer';

export interface WalletTarget {
  from: string;
  chainId: number;
}

export async function assertWalletReady(provider: EIP1193Provider | undefined, target: WalletTarget) {
  const account = await createWalletSigner(provider).getAccount();
  if (account.address.toLowerCase() !== target.from.toLowerCase()) {
    throw new SignerUnavailableError(
      'wallet',
      `Ví đang chọn (${account.address}) khác ví gửi của lệnh (${target.from}). Chọn lại đúng ví rồi thử lại.`,
    );
  }
  const chainId = Number(await provider!.request({ method: 'eth_chainId' }));
  if (chainId !== target.chainId) {
    throw new SignerUnavailableError(
      'wallet',
      `Ví đang ở mạng ${chainId}, lệnh rút cần mạng ${target.chainId}. Chuyển mạng trong ví rồi thử lại.`,
    );
  }
  return account;
}

export async function sendPaymentTransferWithWallet(
  provider: EIP1193Provider | undefined,
  request: WalletTarget & { to: Hex; data: Hex },
): Promise<Hex> {
  const account = await assertWalletReady(provider, request);
  const client = createWalletClient({ account, transport: custom(provider!) });
  return client.sendTransaction({ account, chain: null, to: request.to, data: request.data, value: 0n });
}
