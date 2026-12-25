export const profitDistributorAbi = [
  {
    type: 'function',
    name: 'payoutToken',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    type: 'function',
    name: 'distributionsCount',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'distributions',
    stateMutability: 'view',
    inputs: [{ name: '', type: 'uint256' }],
    outputs: [
      { name: 'snapshotId', type: 'uint256' },
      { name: 'amount', type: 'uint256' },
      { name: 'supplyAtSnapshot', type: 'uint256' },
      { name: 'claimed', type: 'uint256' },
      { name: 'createdAt', type: 'uint64' },
      { name: 'period', type: 'string' },
      { name: 'claimDeadline', type: 'uint64' },
      { name: 'closed', type: 'bool' },
    ],
  },
  {
    type: 'function',
    name: 'entitlementOf',
    stateMutability: 'view',
    inputs: [
      { name: 'id', type: 'uint256' },
      { name: 'account', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'previewClaim',
    stateMutability: 'view',
    inputs: [
      { name: 'id', type: 'uint256' },
      { name: 'account', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'hasClaimed',
    stateMutability: 'view',
    inputs: [
      { name: '', type: 'uint256' },
      { name: '', type: 'address' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'totalReserved',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'unallocatedBalance',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'distributionIdOfPeriod',
    stateMutability: 'view',
    inputs: [{ name: 'period', type: 'string' }],
    outputs: [
      { name: 'exists', type: 'bool' },
      { name: 'id', type: 'uint256' },
    ],
  },

  {
    type: 'function',
    name: 'createDistribution',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'amount', type: 'uint256' },
      { name: 'period', type: 'string' },
    ],
    outputs: [{ name: 'id', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'createDistributionFromPool',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'period', type: 'string' }],
    outputs: [{ name: 'id', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'distributeTo',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'id', type: 'uint256' },
      { name: 'accounts', type: 'address[]' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'closeDistribution',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'id', type: 'uint256' }],
    outputs: [],
  },

  {
    type: 'event',
    name: 'DistributionCreated',
    inputs: [
      { name: 'id', type: 'uint256', indexed: true },
      { name: 'snapshotId', type: 'uint256', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'supplyAtSnapshot', type: 'uint256', indexed: false },
      { name: 'period', type: 'string', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'Claimed',
    inputs: [
      { name: 'id', type: 'uint256', indexed: true },
      { name: 'account', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
    ],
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
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      },
      {
        "internalType": "uint256",
        "name": "deadline",
        "type": "uint256"
      }
    ],
    "name": "ClaimWindowEnded",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      }
    ],
    "name": "DistributionClosed",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      },
      {
        "internalType": "uint256",
        "name": "requested",
        "type": "uint256"
      },
      {
        "internalType": "uint256",
        "name": "remaining",
        "type": "uint256"
      }
    ],
    "name": "DistributionOverdrawn",
    "type": "error"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      },
      {
        "indexed": false,
        "internalType": "uint256",
        "name": "releasedAmount",
        "type": "uint256"
      }
    ],
    "name": "DistributionClosed",
    "type": "event"
  },
  { type: 'error', name: 'EmptyPeriod', inputs: [] },
  { type: 'error', name: 'DuplicatePeriod', inputs: [{ name: 'period', type: 'string' }] },
  { type: 'error', name: 'NothingToDistribute', inputs: [] },
] as const;
