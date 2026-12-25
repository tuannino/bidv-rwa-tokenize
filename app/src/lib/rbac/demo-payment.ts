import 'server-only';

import { serverEnv } from '@/lib/config/env';
import { ForbiddenError, assertCan, can } from './can';
import { UNKNOWN_ROLE, isRole, type Role, type RoleOrUnknown } from './permissions';

export class DemoPaymentMintDisabledError extends ForbiddenError {
  constructor(role: RoleOrUnknown) {
    super(role, 'demo:mint-payment');
    this.name = 'DemoPaymentMintDisabledError';
    this.message =
      'Chức năng phát hành VNDB demo đang tắt (ENABLE_DEMO_PAYMENT_MINT=false). ' +
      'Đây là chức năng chỉ dành cho môi trường thử.';
  }
}

export class DemoTokenMintDisabledError extends ForbiddenError {
  constructor(role: RoleOrUnknown) {
    super(role, 'demo:mint-token');
    this.name = 'DemoTokenMintDisabledError';
    this.message =
      'Phát hành token trực tiếp đang tắt (ENABLE_DEMO_TOKEN_MINT=false), chức năng chỉ dành cho ' +
      'dữ liệu thử. Tạo và huỷ token chính thức đi qua màn Lập lệnh và Kiểm soát viên duyệt.';
  }
}

const resolveRole = (role: unknown): RoleOrUnknown => (isRole(role) ? role : UNKNOWN_ROLE);

interface DemoGate {
  flagOn: () => boolean;
  action: 'demo:mint-payment' | 'demo:mint-token';
  disabledError: (role: RoleOrUnknown) => ForbiddenError;
}

const PAYMENT_GATE: DemoGate = {
  flagOn: () => serverEnv().enableDemoPaymentMint,
  action: 'demo:mint-payment',
  disabledError: (role) => new DemoPaymentMintDisabledError(role),
};

const TOKEN_GATE: DemoGate = {
  flagOn: () => serverEnv().enableDemoTokenMint,
  action: 'demo:mint-token',
  disabledError: (role) => new DemoTokenMintDisabledError(role),
};

const allows = (gate: DemoGate, role: unknown): boolean => gate.flagOn() && can(role, gate.action);

function assertGate(gate: DemoGate, role: unknown): asserts role is Role {
  const resolved = resolveRole(role);
  if (!gate.flagOn()) throw gate.disabledError(resolved);
  assertCan(role, gate.action);
}

export function canMintDemoPayment(role: unknown): boolean {
  return allows(PAYMENT_GATE, role);
}

export function assertCanMintDemoPayment(role: unknown): asserts role is Role {
  assertGate(PAYMENT_GATE, role);
}

export function canMintDemoToken(role: unknown): boolean {
  return allows(TOKEN_GATE, role);
}

export function assertCanMintDemoToken(role: unknown): asserts role is Role {
  assertGate(TOKEN_GATE, role);
}
