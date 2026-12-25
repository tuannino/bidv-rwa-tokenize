export function buildPermitTypedData({
  tokenName,
  version,
  chainId,
  verifyingContract,
  owner,
  spender,
  value,
  nonce,
  deadline,
}) {
  if (typeof version !== 'string' || version.length === 0) {
    throw new Error('buildPermitTypedData: thiếu version EIP-712 của token (đọc từ eip712Domain()).');
  }
  return {
    domain: {
      name: tokenName,
      version,
      chainId,
      verifyingContract,
    },
    types: {
      Permit: [
        { name: 'owner', type: 'address' },
        { name: 'spender', type: 'address' },
        { name: 'value', type: 'uint256' },
        { name: 'nonce', type: 'uint256' },
        { name: 'deadline', type: 'uint256' },
      ],
    },
    primaryType: 'Permit',
    message: { owner, spender, value, nonce, deadline },
  };
}
