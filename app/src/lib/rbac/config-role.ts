import { ForbiddenError, assertCan } from './can';
import { ROLES, isRole, type Role } from './permissions';

export const CONFIG_ROLES: Record<Role, boolean> = {
  INVESTOR: false,
  SELLER: false,
  TELLER: true,
  CONTROLLER: false,
};

export function isConfigRole(role: unknown): boolean {
  return isRole(role) && CONFIG_ROLES[role];
}

export const CONFIG_ROLE_NAMES: readonly Role[] = ROLES.filter((role) => CONFIG_ROLES[role]);

export class NotConfigRoleError extends ForbiddenError {
  constructor(role: Role) {
    super(role, 'treasury:manage');
    this.name = 'NotConfigRoleError';
    this.message =
      `Vai ${role} có quyền "treasury:manage" nhưng KHÔNG được đổi tham số hệ thống ` +
      `(isConfig = false). Đổi giá phát hành là quyết định riêng, cấp tách khỏi quyền quản trị ví.`;
  }
}

export function assertCanConfigure(role: unknown): asserts role is Role {
  assertCan(role, 'treasury:manage');
  if (!isConfigRole(role)) throw new NotConfigRoleError(role);
}
