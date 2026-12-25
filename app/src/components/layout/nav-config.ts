import type { Role } from '@/lib/rbac';

export type NavIconName =
  | 'LayoutDashboard'
  | 'Wind'
  | 'Scale'
  | 'UserCheck'
  | 'Coins'
  | 'ScrollText'
  | 'ShoppingCart'
  | 'TrendingUp'
  | 'Wallet'
  | 'Banknote'
  | 'UserCog'
  | 'ClipboardList'
  | 'ShieldCheck'
  | 'ArrowLeftRight'
  | 'Receipt'
  | 'Undo2'
  | 'BadgeCheck';

export type PendingWorkKey = 'draft' | 'approval';

export type PendingWorkCounts = Record<PendingWorkKey, number>;

export interface NavItem {
  href: string;
  label: string;
  icon: NavIconName;
  shortcut: string;
  disabled?: boolean;
  pendingWork?: PendingWorkKey;
  hint: string;
}

export interface NavGroup {
  label: string | null;
  items: readonly NavItem[];
  collapsible?: boolean;
}

export interface NavSection {
  groups: readonly NavGroup[];
}

export const INVESTOR_NAV: NavSection = {
  groups: [
    {
      label: null,
      items: [
        {
          href: '/portfolio',
          label: 'Tổng quan',
          icon: 'LayoutDashboard',
          shortcut: 'E',
          hint: 'Xem số WPT đang giữ, tình trạng phát hành và các dự án đã token hoá.',
        },
        {
          href: '/trade',
          label: 'Giao dịch token',
          icon: 'ShoppingCart',
          shortcut: 'G',
          hint: 'Đặt lệnh giao dịch WPT bằng VNDB theo giá phát hành.',
        },
        {
          href: '/orders',
          label: 'Quản lý lệnh',
          icon: 'ScrollText',
          shortcut: 'Q',
          hint: 'Theo dõi các lệnh đã đặt và trạng thái quyết toán.',
        },
        {
          href: '/withdraw',
          label: 'Rút VNDB',
          icon: 'Banknote',
          shortcut: 'R',
          hint: 'Chuyển VNDB từ ví của bạn sang ví nhận đã đăng ký, xác nhận bằng mã một lần.',
        },
        {
          href: '/wallet',
          label: 'Kết nối ví',
          icon: 'Wallet',
          shortcut: 'V',
          hint: 'Kết nối ví tự quản để xem tài sản và ký giao dịch.',
        },
        {
          href: '/account',
          label: 'Thông tin tài khoản',
          icon: 'UserCog',
          shortcut: 'T',
          hint: 'Xem hồ sơ và ví gắn với tài khoản đang đăng nhập.',
        },
      ],
    },
  ],
};

export const SELLER_NAV: NavSection = {
  groups: [
    {
      label: null,
      items: [
        {
          href: '/seller',
          label: 'Tổng quan',
          icon: 'LayoutDashboard',
          shortcut: 'E',
          hint: 'Xem tình hình bán token, nguồn cung và số dư ví của người bán.',
        },
        {
          href: '/seller/transactions',
          label: 'Danh sách giao dịch',
          icon: 'Receipt',
          shortcut: 'D',
          hint: 'Xem lệnh mua bán đã khớp với ví người bán và các lệnh rút VNDB.',
        },
        {
          href: '/seller/withdraw',
          label: 'Tạo lệnh rút',
          icon: 'Banknote',
          shortcut: 'R',
          hint: 'Rút VNDB từ vault thanh toán về ví nhận, xác nhận bằng mã một lần.',
        },
        {
          href: '/wallet',
          label: 'Kết nối ví',
          icon: 'Wallet',
          shortcut: 'V',
          hint: 'Kết nối ví tự quản để xem tài sản và ký giao dịch.',
        },
        {
          href: '/account',
          label: 'Thông tin tài khoản',
          icon: 'UserCog',
          shortcut: 'T',
          hint: 'Xem hồ sơ và ví gắn với tài khoản đang đăng nhập.',
        },
      ],
    },
  ],
};

export const TELLER_NAV: NavSection = {
  groups: [
    {
      label: 'Vận hành',
      items: [
        {
          href: '/',
          label: 'Bảng điều khiển',
          icon: 'LayoutDashboard',
          shortcut: 'E',
          hint: 'Xem nhanh số liệu tổng hợp về dự án, token, nhà đầu tư và lợi tức.',
        },
        {
          href: '/draft',
          label: 'Lập lệnh',
          icon: 'ClipboardList',
          shortcut: 'L',
          hint: 'Lập yêu cầu phát hành hoặc huỷ token để Kiểm soát viên duyệt.',
          pendingWork: 'draft',
        },
        {
          href: '/transactions',
          label: 'Giao dịch',
          icon: 'ArrowLeftRight',
          shortcut: 'G',
          hint: 'Theo dõi mọi lệnh mua bán và xử lý lệnh bị kẹt.',
        },
        {
          href: '/distribution',
          label: 'Chia lợi nhuận (chỉ xem)',
          icon: 'TrendingUp',
          shortcut: 'C',
          hint: 'Xem các kỳ chia lợi nhuận và trạng thái chi trả.',
        },
        {
          href: '/vault',
          label: 'Vault thanh toán SPV',
          icon: 'Banknote',
          shortcut: 'K',
          hint: 'Xem lượng WPT, VNDB đang giữ và phần tiền bị khoá trong vault của SPV.',
        },
        {
          href: '/config',
          label: 'Giá và phát hành',
          icon: 'Coins',
          shortcut: 'H',
          hint: 'Đặt giá phát hành WPT và theo dõi tình trạng phát hành.',
        },
        {
          href: '/recall',
          label: 'Thu hồi token (chỉ xem)',
          icon: 'Undo2',
          shortcut: 'U',
          hint: 'Xem lịch và trạng thái thu hồi WPT khi dự án hết hạn.',
        },
      ],
    },
    {
      label: 'Tài khoản',
      items: [
        {
          href: '/account',
          label: 'Thông tin tài khoản',
          icon: 'UserCog',
          shortcut: 'T',
          hint: 'Xem hồ sơ cán bộ của tài khoản đang đăng nhập.',
        },
      ],
    },
  ],
};

export const CONTROLLER_NAV: NavSection = {
  groups: [
    {
      label: 'Vận hành',
      items: [
        {
          href: '/',
          label: 'Bảng điều khiển',
          icon: 'LayoutDashboard',
          shortcut: 'E',
          hint: 'Xem nhanh số liệu tổng hợp về dự án, token, nhà đầu tư và lợi tức.',
        },
        {
          href: '/transactions',
          label: 'Giao dịch',
          icon: 'ArrowLeftRight',
          shortcut: 'G',
          hint: 'Theo dõi mọi lệnh mua bán và bước quyết toán hiện tại.',
        },
        {
          href: '/distribution',
          label: 'Chia lợi nhuận',
          icon: 'TrendingUp',
          shortcut: 'C',
          hint: 'Duyệt số tiền của kỳ và chia lợi nhuận cho người nắm giữ WPT.',
        },
        {
          href: '/vault',
          label: 'Vault thanh toán SPV',
          icon: 'Banknote',
          shortcut: 'K',
          hint: 'Xem số dư vault của SPV, đối soát lệnh rút và cấu hình mức khoá.',
        },
        {
          href: '/config',
          label: 'Giá và phát hành',
          icon: 'Coins',
          shortcut: 'H',
          hint: 'Xem giá phát hành WPT và tình trạng phát hành.',
        },
        {
          href: '/recall',
          label: 'Thu hồi token',
          icon: 'Undo2',
          shortcut: 'U',
          hint: 'Lập lịch, đóng băng và thu hồi WPT khi dự án hết hạn.',
        },
      ],
    },
    {
      label: 'Kiểm soát',
      items: [
        {
          href: '/approvals',
          label: 'Phê duyệt lệnh',
          icon: 'ShieldCheck',
          shortcut: 'P',
          hint: 'Duyệt hoặc từ chối yêu cầu phát hành, huỷ token do Giao dịch viên lập.',
          pendingWork: 'approval',
        },
      ],
    },
    {
      label: 'Tài khoản',
      items: [
        {
          href: '/account',
          label: 'Thông tin tài khoản',
          icon: 'UserCog',
          shortcut: 'T',
          hint: 'Xem hồ sơ cán bộ của tài khoản đang đăng nhập.',
        },
      ],
    },
  ],
};

export const DEMO_PAYMENT_NAV_ITEM: NavItem = {
  href: '/demo-payment',
  label: 'Nạp VNDB',
  icon: 'Coins',
  shortcut: 'N',
  hint: 'Nạp VNDB thử vào ví để trình diễn, chỉ dùng trong PoC.',
};

export const WALLET_BINDING_NAV_ITEM: NavItem = {
  href: '/wallet-binding',
  label: 'Định danh ví',
  icon: 'BadgeCheck',
  shortcut: 'I',
  hint: 'Định danh ví trên chuỗi và gắn ví vào hồ sơ khách hàng.',
};

export const HIDDEN_OPS_GROUP_LABEL = 'Nghiệp vụ ẩn';

export function withHiddenOps(
  nav: NavSection,
  input: { demoPayment: boolean; walletBinding: boolean },
): NavSection {
  const items = [
    ...(input.demoPayment ? [DEMO_PAYMENT_NAV_ITEM] : []),
    ...(input.walletBinding ? [WALLET_BINDING_NAV_ITEM] : []),
  ];
  if (items.length === 0) return nav;
  const [first, ...rest] = nav.groups;
  return { groups: [first, { label: HIDDEN_OPS_GROUP_LABEL, collapsible: true, items }, ...rest] };
}

export const NAV_BY_ROLE: Record<Role, NavSection> = {
  INVESTOR: INVESTOR_NAV,
  SELLER: SELLER_NAV,
  TELLER: TELLER_NAV,
  CONTROLLER: CONTROLLER_NAV,
};
