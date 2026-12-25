import {
  ROLE_PERMISSIONS,
  UNKNOWN_ROLE,
  isRole,
  type Action,
  type Role,
  type RoleOrUnknown,
} from './permissions';

export class ForbiddenError extends Error {
  readonly role: RoleOrUnknown;
  readonly action: Action;

  constructor(role: RoleOrUnknown, action: Action) {
    super(`Vai trò ${role} không có quyền "${action}".`);
    this.name = 'ForbiddenError';
    this.role = role;
    this.action = action;
  }
}

export function can(role: unknown, action: Action): boolean {
  return isRole(role) && ROLE_PERMISSIONS[role].includes(action);
}

export function assertCan(role: unknown, action: Action): asserts role is Role {
  if (!isRole(role)) throw new ForbiddenError(UNKNOWN_ROLE, action);
  if (!can(role, action)) throw new ForbiddenError(role, action);
}

export function permissionsOf(role: unknown): readonly Action[] {
  return isRole(role) ? ROLE_PERMISSIONS[role] : [];
}
