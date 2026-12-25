import { afterEach, describe, expect, it } from 'vitest';
import {
  ACTIONS,
  ForbiddenError,
  UNKNOWN_ROLE,
  ROLES,
  assertCan,
  can,
  isRole,
  permissionsOf,
  type Action,
  type Role,
} from '@/lib/rbac';
import { resetServerEnvCache } from '@/lib/config/env';
import {
  DemoPaymentMintDisabledError,
  DemoTokenMintDisabledError,
  assertCanMintDemoPayment,
  assertCanMintDemoToken,
  canMintDemoPayment,
  canMintDemoToken,
} from '@/lib/rbac/demo-payment';
import { assertCanConfigure, isConfigRole } from '@/lib/rbac/config-role';

describe('RBAC — bốn vai trò theo tài liệu yêu cầu (FE-20 ca 1)', () => {
  it('đúng bốn vai: INVESTOR, SELLER, TELLER, CONTROLLER', () => {
    expect([...ROLES]).toEqual(['INVESTOR', 'SELLER', 'TELLER', 'CONTROLLER']);
  });

  it('hai vai cũ KHÔNG còn trong danh sách', () => {
    for (const removed of ['BANK_ADMIN', 'COMPLIANCE', 'AUDITOR']) {
      expect((ROLES as readonly string[]).includes(removed), `${removed} đã gỡ`).toBe(false);
      expect(isRole(removed), `${removed} không còn hợp lệ`).toBe(false);
    }
  });

  it('mọi role đều có bảng quyền (không role nào bị bỏ sót)', () => {
    for (const role of ROLES) {
      expect(Array.isArray(permissionsOf(role)), role).toBe(true);
    }
  });
});

describe('RBAC — can(role, action)', () => {
  it('FE-22 ca 9 — Giao dịch viên không còn quyền tạo và huỷ token trực tiếp', () => {
    expect(can('TELLER', 'token:mint')).toBe(false);
    expect(can('TELLER', 'token:burn')).toBe(false);
    for (const role of ROLES) {
      expect(can(role, 'token:mint'), `${role} × token:mint`).toBe(false);
      expect(can(role, 'token:burn'), `${role} × token:burn`).toBe(false);
    }
    expect(can('TELLER', 'order:draft')).toBe(true);
    expect(can('CONTROLLER', 'order:approve')).toBe(true);
  });

  it('CONTROLLER chỉ đọc: không một quyền ghi nào, kể cả việc của vai tuân thủ cũ', () => {
    const writeActions = [
      'token:mint',
      'token:burn',
      'token:freeze',
      'token:clawback',
      'token:transfer',
      'investor:whitelist',
      'kyc:approve',
      'order:place',
      'order:execute',
      'order:expire',
    ] as const;

    for (const action of writeActions) {
      expect(can('CONTROLLER', action), `CONTROLLER không được ${action}`).toBe(false);
    }
    expect(can('CONTROLLER', 'audit:read')).toBe(true);
  });

  it('ba quyền của vai tuân thủ cũ vẫn có chủ, và chủ đó là TELLER', () => {
    for (const action of ['investor:whitelist', 'kyc:approve', 'token:freeze'] as const) {
      expect(can('TELLER', action), `TELLER phải làm được ${action}`).toBe(true);
    }
  });

  it('cổng khu vực nhà đầu tư: CHỈ INVESTOR có portfolio:read', () => {
    expect(can('INVESTOR', 'portfolio:read')).toBe(true);

    for (const role of ['SELLER', 'TELLER', 'CONTROLLER'] as const) {
      expect(can(role, 'portfolio:read'), `${role} KHÔNG được vào khu vực nhà đầu tư`).toBe(false);
    }
  });

  it('SC-07 — chỉ hai vai vận hành đọc được vault', () => {
    expect(can('TELLER', 'vault:read')).toBe(true);
    expect(can('CONTROLLER', 'vault:read')).toBe(true);
    expect(can('INVESTOR', 'vault:read')).toBe(false);
    expect(can('SELLER', 'vault:read')).toBe(false);
  });

  it('portfolio:read KHÔNG bị lẫn vào nhóm chỉ-đọc dùng chung', () => {
    const readOnlyShared = ['balance:read', 'txn:read', 'audit:read'] as const;
    for (const action of readOnlyShared) {
      expect(can('CONTROLLER', action), `CONTROLLER vẫn phải có ${action}`).toBe(true);
    }
    for (const role of ['SELLER', 'TELLER', 'CONTROLLER'] as const) {
      expect(permissionsOf(role), role).not.toContain('portfolio:read');
    }
  });

  it('lệnh mua: nhà đầu tư ĐẶT, ngân hàng KHỚP — hai quyền tách rời', () => {
    expect(can('INVESTOR', 'order:place')).toBe(true);
    expect(can('INVESTOR', 'order:execute')).toBe(false);

    expect(can('TELLER', 'order:execute')).toBe(true);
    expect(can('TELLER', 'order:place')).toBe(false);

    expect(can('CONTROLLER', 'order:place')).toBe(false);
    expect(can('CONTROLLER', 'order:execute')).toBe(false);
  });

  it('order:read:all là thứ phân biệt R5.1 với R5.2, không phải if role', () => {
    for (const role of ROLES) {
      expect(can(role, 'order:read'), `${role} phải đọc được lệnh`).toBe(true);
    }
    expect(can('INVESTOR', 'order:read:all'), 'INVESTOR chỉ xem lệnh của ví mình').toBe(false);
    for (const role of ['SELLER', 'TELLER', 'CONTROLLER'] as const) {
      expect(can(role, 'order:read:all'), `${role} xem được toàn hệ`).toBe(true);
    }
  });

  it('order:expire chỉ TELLER — dọn lệnh treo là thao tác ghi', () => {
    expect(can('TELLER', 'order:expire')).toBe(true);
    for (const role of ['INVESTOR', 'SELLER', 'CONTROLLER'] as const) {
      expect(can(role, 'order:expire'), `${role} không được dọn lệnh`).toBe(false);
    }
  });

  it('role lạ KHÔNG mặc định cho qua', () => {
    for (const value of ['admin', 'ADMIN', '', null, undefined, 42, {}]) {
      expect(can(value, 'token:mint'), `${String(value)} không được mint`).toBe(false);
    }
    expect(can('nguoi-la', 'balance:read')).toBe(false);
  });

  it('assertCan ném ForbiddenError kèm role + action', () => {
    expect(() => assertCan('INVESTOR', 'token:mint')).toThrow(ForbiddenError);
    try {
      assertCan('INVESTOR', 'token:mint');
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenError);
      expect((error as ForbiddenError).role).toBe('INVESTOR');
      expect((error as ForbiddenError).action).toBe('token:mint');
    }
    expect(() => assertCan('TELLER', 'token:mint')).toThrow(ForbiddenError);
    expect(() => assertCan('TELLER', 'order:draft')).not.toThrow();
  });
});

describe('BE-13 ca 1: RBAC đóng cho vai lạ (QĐ-A)', () => {
  const STRANGE = ['UNKNOWN', 'nguoi-la', 'seller', 'BANK_ADMIN', '', ' ', null, undefined, 42, 0, {}, [], 'SELLER ', '{"role":"SELLER"}'];

  it('can sai với MỌI quyền, permissionsOf rỗng', () => {
    for (const value of STRANGE) {
      expect(permissionsOf(value), JSON.stringify(value)).toEqual([]);
      for (const action of ACTIONS) {
        expect(can(value, action), `${JSON.stringify(value)} / ${action}`).toBe(false);
      }
    }
  });

  it('assertCan ném ForbiddenError ghi vai là UNKNOWN, không mượn tên vai thật', () => {
    for (const value of STRANGE) {
      try {
        assertCan(value, 'vault:withdraw');
        expect.unreachable(`${JSON.stringify(value)} không được qua`);
      } catch (error) {
        expect(error).toBeInstanceOf(ForbiddenError);
        expect((error as ForbiddenError).role).toBe(UNKNOWN_ROLE);
      }
    }
  });

  it('ba quyền vault mới: chỉ CONTROLLER cấu hình và xử lý NEEDS_REVIEW, chỉ SELLER rút', () => {
    const holders = (action: Action) => ROLES.filter((role) => can(role, action));
    expect(holders('vault:configure')).toEqual(['CONTROLLER']);
    expect(holders('vault:reconcile')).toEqual(['CONTROLLER']);
    expect(holders('vault:withdraw')).toEqual(['SELLER']);
  });

  it('SELLER vẫn KHÔNG đọc được dữ liệu toàn hệ', () => {
    for (const action of ['audit:read', 'reconcile:read'] as const) {
      expect(can('SELLER', action), action).toBe(false);
    }
  });

  it('lớp hai (cấu hình, dữ liệu thử) cũng đóng với vai lạ', () => {
    for (const value of STRANGE) {
      expect(isConfigRole(value), JSON.stringify(value)).toBe(false);
      expect(() => assertCanConfigure(value)).toThrow(ForbiddenError);
    }
  });
});

const PERMISSIONS_BEFORE_BE08: Record<Role, readonly Action[]> = {
  INVESTOR: ['token:transfer', 'portfolio:read', 'balance:read', 'txn:read'],
  SELLER: [],
  TELLER: [
    'token:mint',
    'token:burn',
    'token:freeze',
    'token:clawback',
    'investor:whitelist',
    'kyc:approve',
    'balance:read',
    'txn:read',
    'audit:read',
  ],
  CONTROLLER: ['balance:read', 'txn:read', 'audit:read'],
};

const ACTIONS_BEFORE_BE08: readonly Action[] = [
  'token:mint',
  'token:burn',
  'token:freeze',
  'token:clawback',
  'investor:whitelist',
  'kyc:approve',
  'token:transfer',
  'balance:read',
  'txn:read',
  'audit:read',
  'portfolio:read',
];

const NEW_ACTIONS: ReadonlyArray<{ action: Action; allowed: readonly Role[]; why: string }> = [
  { action: 'order:place', allowed: ['INVESTOR'], why: 'nhà đầu tư đặt lệnh, ngân hàng không đặt thay' },
  { action: 'order:execute', allowed: ['TELLER'], why: 'chỉ ngân hàng khớp lệnh và chuyển tiền' },
  { action: 'distribution:snapshot', allowed: ['TELLER'], why: 'chốt quyền là quyết định của ngân hàng' },
  { action: 'distribution:execute', allowed: ['TELLER'], why: 'kiểm soát viên giám sát, không tự chi trả' },
  { action: 'settlement:initiate', allowed: ['CONTROLLER'], why: 'BE-05 chuyển quyền mở đợt sang Kiểm soát viên' },
  { action: 'settlement:set-nav', allowed: ['TELLER'], why: 'đặt giá hoàn vốn là việc của ngân hàng' },
  { action: 'settlement:confirm', allowed: ['INVESTOR'], why: 'nhà đầu tư tự xác nhận hoàn vốn' },
  { action: 'treasury:manage', allowed: ['TELLER'], why: 'quản trị ví SPV và ví chia lợi nhuận' },
  {
    action: 'reconcile:read',
    allowed: ['TELLER', 'CONTROLLER'],
    why: 'báo cáo đối soát là dữ liệu toàn hệ — nhà đầu tư và người bán chỉ xem phần của mình',
  },
  { action: 'demo:mint-payment', allowed: ['TELLER'], why: 'chỉ môi trường thử, và còn cần cờ' },
];

const BE02_ACTIONS: ReadonlyArray<{ action: Action; allowed: readonly Role[]; why: string }> = [
  {
    action: 'order:expire',
    allowed: ['TELLER'],
    why: 'dọn lệnh treo là thao tác GHI, chỉ ngân hàng',
  },
  {
    action: 'order:read',
    allowed: ['INVESTOR', 'SELLER', 'TELLER', 'CONTROLLER'],
    why: 'ai cũng xem được lệnh; phạm vi ví do order:read:all quyết định',
  },
  {
    action: 'order:read:all',
    allowed: ['SELLER', 'TELLER', 'CONTROLLER'],
    why: 'bỏ trống bộ lọc ví: hai vai vận hành và Người bán (BE-14); nhà đầu tư chỉ xem ví mình',
  },
];

const FE20_AREA_GATES: ReadonlyArray<{ action: Action; allowed: readonly Role[]; why: string }> = [
  {
    action: 'seller:read',
    allowed: ['SELLER'],
    why: 'khu vực Người bán chỉ của Người bán — cũng là thứ chặn ba vai kia',
  },
  {
    action: 'ops:read',
    allowed: ['TELLER', 'CONTROLLER'],
    why: 'khu vực Vận hành mở cho cả hai vai vận hành; nhà đầu tư và người bán bị chặn (ca 3)',
  },
  {
    action: 'vault:read',
    allowed: ['TELLER', 'CONTROLLER'],
    why: 'SC-07: trạng thái vault công khai cho đúng hai vai vận hành',
  },
  {
    action: 'ops:draft:read',
    allowed: ['TELLER'],
    why: 'chỉ Giao dịch viên lập lệnh; Kiểm soát viên không lập lệnh mình sẽ duyệt (ca 5)',
  },
  {
    action: 'ops:approve:read',
    allowed: ['CONTROLLER'],
    why: 'chỉ Kiểm soát viên duyệt; Giao dịch viên không duyệt lệnh mình lập (ca 4)',
  },
  {
    action: 'wallet:connect',
    allowed: ['INVESTOR', 'SELLER'],
    why: 'chỉ hai vai khách hàng ký bằng ví trình duyệt; thao tác ngân hàng ký bằng khóa máy chủ',
  },
];

const BE12_ACTIONS: ReadonlyArray<{ action: Action; allowed: readonly Role[]; why: string }> = [
  {
    action: 'order:draft',
    allowed: ['TELLER'],
    why: 'Giao dịch viên lập yêu cầu Mint/Burn',
  },
  {
    action: 'order:approve',
    allowed: ['CONTROLLER'],
    why: 'Kiểm soát viên duyệt hoặc từ chối yêu cầu Mint/Burn',
  },
];

const FE22_ACTIONS: ReadonlyArray<{ action: Action; allowed: readonly Role[]; why: string }> = [
  { action: 'token:mint', allowed: [], why: 'tạo token chỉ qua lập–duyệt hoặc đường dữ liệu thử' },
  { action: 'token:burn', allowed: [], why: 'huỷ token chỉ qua lập–duyệt' },
  {
    action: 'demo:mint-token',
    allowed: ['TELLER'],
    why: 'dữ liệu thử, và còn cần cờ ENABLE_DEMO_TOKEN_MINT',
  },
];

const BE13_ACTIONS: ReadonlyArray<{ action: Action; allowed: readonly Role[]; why: string }> = [
  { action: 'vault:configure', allowed: ['CONTROLLER'], why: 'Kiểm soát viên cấu hình khoá và ví nhận' },
  { action: 'vault:withdraw', allowed: ['SELLER'], why: 'Người bán tự rút, không qua duyệt (chốt 07/10)' },
  { action: 'vault:reconcile', allowed: ['CONTROLLER'], why: 'xử lý lệnh rút không xác định được kết cục' },
];

const FE08_ACTIONS: ReadonlyArray<{ action: Action; allowed: readonly Role[]; why: string }> = [
  {
    action: 'distribution:approve',
    allowed: ['CONTROLLER'],
    why: 'không đồng VNDB nào rời quỹ chia khi chưa có Kiểm soát viên duyệt đúng số',
  },
];

const BE05_ACTIONS: ReadonlyArray<{ action: Action; allowed: readonly Role[]; why: string }> = [
  { action: 'settlement:recall', allowed: ['CONTROLLER'], why: 'chỉ Kiểm soát viên đóng băng và thu hồi token' },
];

const FE23_ACTIONS: ReadonlyArray<{ action: Action; allowed: readonly Role[]; why: string }> = [
  { action: 'payment:withdraw', allowed: ['INVESTOR'], why: 'chỉ Nhà đầu tư rút VNDB từ ví đã định danh của mình' },
];

const IN04_ACTIONS: ReadonlyArray<{ action: Action; allowed: readonly Role[]; why: string }> = [
  { action: 'custody:toggle', allowed: ['TELLER', 'CONTROLLER'], why: 'hai vai vận hành bật tắt Lưu ký Fireblocks' },
];

const INTENTIONALLY_REMOVED: Partial<Record<Role, readonly Action[]>> = {
  TELLER: ['token:mint', 'token:burn', 'settlement:initiate'],
};

const ALL_WRITE_ACTIONS: readonly Action[] = [
  'token:mint',
  'token:burn',
  'token:freeze',
  'token:clawback',
  'token:transfer',
  'investor:whitelist',
  'kyc:approve',
  'order:place',
  'order:execute',
  'distribution:snapshot',
  'distribution:execute',
  'settlement:initiate',
  'settlement:recall',
  'settlement:set-nav',
  'settlement:confirm',
  'treasury:manage',
  'demo:mint-payment',
  'order:expire',
  'order:draft',
  'order:approve',
  'demo:mint-token',
  'vault:configure',
  'vault:withdraw',
  'vault:reconcile',
  'distribution:approve',
  'payment:withdraw',
  'custody:toggle',
];

describe('RBAC — ma trận quyền ba luồng (BE-08) + cổng khu vực (FE-20)', () => {
  it.each([...NEW_ACTIONS, ...BE02_ACTIONS, ...FE20_AREA_GATES, ...BE12_ACTIONS, ...FE22_ACTIONS, ...BE13_ACTIONS, ...FE08_ACTIONS, ...BE05_ACTIONS, ...FE23_ACTIONS, ...IN04_ACTIONS])(
    '$action: chỉ $allowed được, các vai khác bị chặn ($why)',
    ({ action, allowed }) => {
      for (const role of ROLES) {
        const expected = allowed.includes(role);
        expect(can(role, action), `${role} × ${action} phải là ${expected}`).toBe(expected);
      }
    },
  );

  it('mọi hành động mới đều có dòng trong bảng test (R4.4)', () => {
    const covered = new Set<string>([
      ...ACTIONS_BEFORE_BE08,
      ...NEW_ACTIONS.map((row) => row.action),
      ...BE02_ACTIONS.map((row) => row.action),
      ...FE20_AREA_GATES.map((row) => row.action),
      ...BE12_ACTIONS.map((row) => row.action),
      ...FE22_ACTIONS.map((row) => row.action),
      ...BE13_ACTIONS.map((row) => row.action),
      ...FE08_ACTIONS.map((row) => row.action),
      ...BE05_ACTIONS.map((row) => row.action),
      ...FE23_ACTIONS.map((row) => row.action),
      ...IN04_ACTIONS.map((row) => row.action),
    ]);
    const missing = ACTIONS.filter((action) => !covered.has(action));
    expect(
      missing,
      `thêm dòng cho các action này vào NEW_ACTIONS, BE02_ACTIONS, FE20_AREA_GATES, BE12_ACTIONS, FE22_ACTIONS hoặc BE13_ACTIONS: ${missing.join(', ')}`,
    ).toEqual([]);
  });

  it('TELLER KHÔNG đặt lệnh và KHÔNG xác nhận hoàn vốn thay nhà đầu tư', () => {
    expect(can('TELLER', 'order:place')).toBe(false);
    expect(can('TELLER', 'settlement:confirm')).toBe(false);
  });

  it('CONTROLLER giám sát chứ không thực hiện giao dịch tiền', () => {
    expect(can('CONTROLLER', 'reconcile:read')).toBe(true);
    for (const action of ['order:execute', 'distribution:execute', 'settlement:set-nav'] as const) {
      expect(can('CONTROLLER', action), `CONTROLLER không được ${action}`).toBe(false);
    }
  });

  it('INVESTOR và SELLER KHÔNG có reconcile:read', () => {
    for (const role of ['INVESTOR', 'SELLER'] as const) {
      expect(can(role, 'reconcile:read'), role).toBe(false);
      expect(permissionsOf(role), role).not.toContain('reconcile:read');
    }
  });

  it('vai trò lạ: không một quyền GHI nào, và từ BE-13 cũng không quyền ĐỌC nào', () => {
    for (const value of ['admin', 'ADMIN', 'BANK-ADMIN', 'AUDITOR', '', null, undefined, 42, {}, []]) {
      for (const action of ALL_WRITE_ACTIONS) {
        expect(can(value, action), `${String(value)} không được ${action}`).toBe(false);
      }
    }
    expect(can('nguoi-la', 'balance:read')).toBe(false);
    expect(can('nguoi-la', 'txn:read')).toBe(false);
  });

  it('SELLER chỉ có đúng một quyền GHI là vault:withdraw; CONTROLLER chỉ duyệt và cấu hình, xử lý vault', () => {
    expect(ALL_WRITE_ACTIONS.filter((action) => can('SELLER', action))).toEqual(['vault:withdraw']);
    const writes = ALL_WRITE_ACTIONS.filter((action) => can('CONTROLLER', action));
    expect(writes).toEqual(['settlement:initiate', 'settlement:recall', 'order:approve', 'vault:configure', 'vault:reconcile', 'distribution:approve', 'custody:toggle']);
  });

  it('BE-12 việc 4 — không vai nào có cả quyền lập lẫn quyền duyệt', () => {
    for (const role of ROLES) {
      const both = can(role, 'order:draft') && can(role, 'order:approve');
      expect(both, `${role} có cả order:draft và order:approve`).toBe(false);
    }
    expect(ROLES.filter((role) => can(role, 'order:draft'))).toEqual(['TELLER']);
    expect(ROLES.filter((role) => can(role, 'order:approve'))).toEqual(['CONTROLLER']);
  });

  it('không vai trò nào MẤT quyền đang có trước BE-08 (R4.3), trừ các cặp gỡ có chủ ý', () => {
    for (const role of ROLES) {
      const now = permissionsOf(role);
      const removed = INTENTIONALLY_REMOVED[role] ?? [];
      for (const action of PERMISSIONS_BEFORE_BE08[role]) {
        if (removed.includes(action)) {
          expect(now, `${role} phải đã gỡ ${action}`).not.toContain(action);
        } else {
          expect(now, `${role} vẫn phải có ${action}`).toContain(action);
        }
      }
    }
  });
});

const setFlag = (value: string | undefined) => {
  if (value === undefined) delete process.env.ENABLE_DEMO_PAYMENT_MINT;
  else process.env.ENABLE_DEMO_PAYMENT_MINT = value;
  resetServerEnvCache();
};

const setTokenFlag = (value: string | undefined) => {
  if (value === undefined) delete process.env.ENABLE_DEMO_TOKEN_MINT;
  else process.env.ENABLE_DEMO_TOKEN_MINT = value;
  resetServerEnvCache();
};

afterEach(() => {
  setFlag(undefined);
  setTokenFlag(undefined);
});

describe('demo:mint-payment — cờ trước, quyền sau', () => {
  it('KHÔNG đặt cờ thì bản PoC mặc định BẬT cho TELLER', () => {
    setFlag(undefined);
    expect(canMintDemoPayment('TELLER')).toBe(true);
  });

  it('cờ đặt false thì TELLER bị từ chối dù CÓ quyền RBAC', () => {
    setFlag('false');
    expect(can('TELLER', 'demo:mint-payment')).toBe(true);
    expect(canMintDemoPayment('TELLER')).toBe(false);
  });

  it('cờ bật thì CHỈ TELLER được — cờ không tự cấp quyền cho vai khác (R2.5)', () => {
    setFlag('true');
    expect(canMintDemoPayment('TELLER')).toBe(true);
    for (const role of ['INVESTOR', 'SELLER', 'CONTROLLER'] as const) {
      expect(canMintDemoPayment(role), `${role} không được dù cờ đã bật`).toBe(false);
    }
    expect(canMintDemoPayment('nguoi-la')).toBe(false);
  });

  it('cờ tắt: assert ném lỗi nói đúng nguyên nhân là CỜ, không phải vai', () => {
    setFlag('false');
    expect(() => assertCanMintDemoPayment('TELLER')).toThrow(DemoPaymentMintDisabledError);
    expect(() => assertCanMintDemoPayment('TELLER')).toThrow(/ENABLE_DEMO_PAYMENT_MINT/);
  });

  it('lỗi cờ tắt vẫn là ForbiddenError nên toResult() quy về 403', () => {
    setFlag('false');
    try {
      assertCanMintDemoPayment('TELLER');
      expect.unreachable('phải ném lỗi khi cờ tắt');
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenError);
      expect((error as ForbiddenError).action).toBe('demo:mint-payment');
    }
  });

  it('cờ bật nhưng thiếu quyền: ném ForbiddenError thường', () => {
    setFlag('true');
    expect(() => assertCanMintDemoPayment('CONTROLLER')).toThrow(ForbiddenError);
    expect(() => assertCanMintDemoPayment('CONTROLLER')).not.toThrow(DemoPaymentMintDisabledError);
    expect(() => assertCanMintDemoPayment('TELLER')).not.toThrow();
  });

  it('nhận các cách viết "bật" thường gặp; rỗng dùng mặc định demo, giá trị khác là tắt', () => {
    for (const on of ['true', '1', 'yes', 'on', 'TRUE', ' true ', '']) {
      setFlag(on);
      expect(canMintDemoPayment('TELLER'), `"${on}" phải là bật`).toBe(true);
    }
    for (const off of ['false', '0', 'no', 'bat']) {
      setFlag(off);
      expect(canMintDemoPayment('TELLER'), `"${off}" phải là tắt`).toBe(false);
    }
  });
});

describe('demo:mint-token — cờ trước, quyền sau (cùng khuôn demo:mint-payment)', () => {
  it('KHÔNG đặt cờ thì mặc định TẮT: Giao dịch viên bị từ chối dù có quyền', () => {
    setTokenFlag(undefined);
    expect(can('TELLER', 'demo:mint-token')).toBe(true);
    expect(canMintDemoToken('TELLER')).toBe(false);
    expect(() => assertCanMintDemoToken('TELLER')).toThrow(DemoTokenMintDisabledError);
    expect(() => assertCanMintDemoToken('TELLER')).toThrow(/ENABLE_DEMO_TOKEN_MINT/);
  });

  it('cờ bật thì CHỈ Giao dịch viên — cờ không tự cấp quyền cho vai khác', () => {
    setTokenFlag('true');
    expect(canMintDemoToken('TELLER')).toBe(true);
    for (const role of ['INVESTOR', 'SELLER', 'CONTROLLER', 'nguoi-la'] as const) {
      expect(canMintDemoToken(role), `${role} không được dù cờ đã bật`).toBe(false);
    }
    expect(() => assertCanMintDemoToken('CONTROLLER')).toThrow(ForbiddenError);
    expect(() => assertCanMintDemoToken('CONTROLLER')).not.toThrow(DemoTokenMintDisabledError);
  });

  it('hai cờ độc lập: bật cờ VNDB không mở đường tạo WPT, và ngược lại', () => {
    setFlag('true');
    setTokenFlag(undefined);
    expect(canMintDemoPayment('TELLER')).toBe(true);
    expect(canMintDemoToken('TELLER')).toBe(false);
    setFlag('false');
    setTokenFlag('true');
    expect(canMintDemoPayment('TELLER')).toBe(false);
    expect(canMintDemoToken('TELLER')).toBe(true);
  });
});

describe('BE-16 — Người bán, Nhà đầu tư, Kiểm soát viên KHÔNG có quyền nạp mô phỏng', () => {
  it.each(['demo:mint-payment', 'demo:mint-token'] as const)(
    '%s: đúng một vai TELLER trong bảng quyền, Người bán KHÔNG có',
    (action) => {
      expect(ROLES.filter((role) => can(role, action))).toEqual(['TELLER']);
      expect(can('SELLER', action), 'Người bán là pháp nhân ngoài ngân hàng').toBe(false);
    },
  );

  it('cờ bật vẫn không mở cho ba vai còn lại', () => {
    setFlag('true');
    setTokenFlag('true');
    for (const role of ['SELLER', 'INVESTOR', 'CONTROLLER'] as const) {
      expect(canMintDemoPayment(role), role).toBe(false);
      expect(canMintDemoToken(role), role).toBe(false);
      expect(() => assertCanMintDemoPayment(role), role).toThrow(ForbiddenError);
    }
  });
});
