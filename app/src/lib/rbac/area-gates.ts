import type { Action } from './permissions';

export const AREAS = [
  'investor',
  'seller',
  'ops',
  'draft',
  'approval',
  'wallet',
  'account',
] as const;
export type Area = (typeof AREAS)[number];

export const AREA_GATES: Record<Area, readonly Action[]> = {
  investor: ['portfolio:read'],
  seller: ['seller:read'],
  ops: ['ops:read'],
  draft: ['ops:draft:read'],
  approval: ['ops:approve:read'],
  wallet: ['wallet:connect'],
  account: ['balance:read'],
};

export const AREA_LABELS: Record<Area, string> = {
  investor: 'Nhà đầu tư',
  seller: 'Người bán',
  ops: 'Vận hành',
  draft: 'Lập lệnh',
  approval: 'Phê duyệt lệnh',
  wallet: 'Kết nối ví',
  account: 'Thông tin tài khoản',
};
