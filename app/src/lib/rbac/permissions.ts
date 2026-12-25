export const ROLES = ['INVESTOR', 'SELLER', 'TELLER', 'CONTROLLER'] as const;
export type Role = (typeof ROLES)[number];

export const ACTIONS = [
  'token:mint',
  'token:burn',
  'token:freeze',
  'token:clawback',
  'investor:whitelist',
  'kyc:approve',
  'token:transfer',

  'order:place',
  'order:execute',
  'order:expire',

  'distribution:snapshot',
  'distribution:execute',
  'distribution:approve',

  'settlement:initiate',
  'settlement:recall',
  'settlement:set-nav',
  'settlement:confirm',

  'treasury:manage',

  'demo:mint-payment',

  'demo:mint-token',

  'balance:read',
  'txn:read',
  'audit:read',
  'order:read',
  'order:read:all',
  'reconcile:read',
  'portfolio:read',

  'seller:read',
  'wallet:connect',
  'ops:read',
  'vault:read',
  'ops:draft:read',
  'ops:approve:read',

  'order:draft',
  'order:approve',

  'vault:configure',
  'vault:withdraw',
  'vault:reconcile',

  'payment:withdraw',

  'custody:toggle',
] as const;
export type Action = (typeof ACTIONS)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export const UNKNOWN_ROLE = 'UNKNOWN' as const;
export type RoleOrUnknown = Role | typeof UNKNOWN_ROLE;

const READ_ONLY: Action[] = [
  'balance:read',
  'txn:read',
  'audit:read',
  'order:read',
  'order:read:all',
  'reconcile:read',
  'ops:read',
  'vault:read',
];

export const ROLE_PERMISSIONS: Record<Role, readonly Action[]> = {
  INVESTOR: [
    'token:transfer',
    'order:place',
    'order:read',
    'settlement:confirm',
    'portfolio:read',
    'wallet:connect',
    'balance:read',
    'txn:read',
    'payment:withdraw',
  ],
  SELLER: [
    'seller:read',
    'wallet:connect',
    'balance:read',
    'txn:read',
    'order:read',
    'order:read:all',
    'vault:withdraw',
  ],
  TELLER: [
    'token:freeze',
    'token:clawback',
    'investor:whitelist',
    'kyc:approve',
    'order:execute',
    'order:expire',
    'distribution:snapshot',
    'distribution:execute',
    'settlement:set-nav',
    'treasury:manage',
    'demo:mint-payment',
    'demo:mint-token',
    'ops:draft:read',
    'order:draft',
    'custody:toggle',
    ...READ_ONLY,
  ],
  CONTROLLER: [
    'ops:approve:read',
    'order:approve',
    'vault:configure',
    'vault:reconcile',
    'distribution:approve',
    'settlement:initiate',
    'settlement:recall',
    'custody:toggle',
    ...READ_ONLY,
  ],
};
