import { createWalletClient, custom, type EIP1193Provider, type Hex } from 'viem';
import type { PermitPreparationView } from '@/lib/bank/purchase.service';
import { SignerUnavailableError } from './signer.port';
import { createWalletSigner } from './wallet.signer';

export async function signPermitWithWallet(
  provider: EIP1193Provider | undefined,
  typedData: PermitPreparationView['typedData'],
): Promise<Hex> {
  const account = await createWalletSigner(provider).getAccount();
  if (account.address.toLowerCase() !== typedData.message.owner.toLowerCase()) {
    throw new SignerUnavailableError(
      'wallet',
      `Ví đang chọn (${account.address}) khác ví đặt lệnh (${typedData.message.owner}). Chọn lại đúng ví rồi thử lại.`,
    );
  }
  const client = createWalletClient({ account, transport: custom(provider!) });
  return client.signTypedData({
    account,
    domain: { ...typedData.domain, verifyingContract: typedData.domain.verifyingContract as Hex },
    types: typedData.types,
    primaryType: typedData.primaryType,
    message: {
      owner: typedData.message.owner as Hex,
      spender: typedData.message.spender as Hex,
      value: BigInt(typedData.message.value),
      nonce: BigInt(typedData.message.nonce),
      deadline: BigInt(typedData.message.deadline),
    },
  });
}
