import type { Role } from '@/lib/rbac';

export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  INVESTOR: 'Nhà đầu tư',
  SELLER: 'Người bán',
  TELLER: 'Giao dịch viên',
  CONTROLLER: 'Kiểm soát viên',
};
