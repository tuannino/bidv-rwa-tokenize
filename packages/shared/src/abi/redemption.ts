export const redemptionAbi = [
  {
    type: 'function',
    name: 'rate',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'paused',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'quote',
    stateMutability: 'view',
    inputs: [{ name: 'wptAmount', type: 'uint256' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'payoutToken',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },

  {
    type: 'function',
    name: 'setRate',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'newRate', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'setPaused',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'status', type: 'bool' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'fund',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'amount', type: 'uint256' }],
    outputs: [],
  },

  {
    type: 'function',
    name: 'redeem',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'wptAmount', type: 'uint256' }],
    outputs: [{ name: 'vndAmount', type: 'uint256' }],
  },

  {
    type: 'event',
    name: 'Redeemed',
    inputs: [
      { name: 'account', type: 'address', indexed: true },
      { name: 'wptAmount', type: 'uint256', indexed: false },
      { name: 'vndAmount', type: 'uint256', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'RateUpdated',
    inputs: [{ name: 'newRate', type: 'uint256', indexed: false }],
  },

  {
    type: 'error',
    name: 'AccessControlUnauthorizedAccount',
    inputs: [
      { name: 'account', type: 'address' },
      { name: 'neededRole', type: 'bytes32' },
    ],
  },
  {
    type: 'error',
    name: 'SafeERC20FailedOperation',
    inputs: [{ name: 'token', type: 'address' }],
  },
] as const;
