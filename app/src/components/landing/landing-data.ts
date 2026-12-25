import type { Channel } from '@/lib/session/channel';

export const LANDING_VIDEO_ID = 'M52hkUDVe5w';

export const LANDING_ROLES: readonly {
  channel: Channel;
  code: string;
  title: string;
  body: string;
  cta: string;
  image: string;
}[] = [
  {
    channel: 'investor',
    code: 'NĐT',
    title: 'Nhà đầu tư',
    body: 'Mua bán WPT bằng VNDB, theo dõi tài sản và nhận lợi tức mỗi kỳ.',
    cta: 'Vào khu nhà đầu tư',
    image: 'coin',
  },
  {
    channel: 'seller',
    code: 'NB',
    title: 'Người bán',
    body: 'Pháp nhân SPV theo dõi nguồn cung, giao dịch khớp và rút tiền từ vault.',
    cta: 'Vào khu người bán',
    image: 'office',
  },
  {
    channel: 'teller',
    code: 'GDV',
    title: 'Giao dịch viên',
    body: 'Lập lệnh phát hành, huỷ token và theo dõi vận hành hằng ngày.',
    cta: 'Vào khu vận hành',
    image: 'memo',
  },
  {
    channel: 'controller',
    code: 'KSV',
    title: 'Kiểm soát viên',
    body: 'Duyệt lệnh, duyệt chia lợi nhuận và cấu hình khoá vault.',
    cta: 'Vào khu kiểm soát',
    image: 'check',
  },
];

const NAV_HIDE_AFTER = 160;
const NAV_THRESHOLD = 6;
const TO_TOP_AFTER = 0.8;

export function landingChromeState(input: {
  y: number;
  anchorY: number;
  viewportHeight: number;
  navHidden: boolean;
}): { navHidden: boolean; anchorY: number; showTop: boolean } {
  const { y, viewportHeight } = input;
  const showTop = y > viewportHeight * TO_TOP_AFTER;
  if (y <= NAV_HIDE_AFTER) return { navHidden: false, anchorY: y, showTop };
  if (!input.navHidden) {
    const anchorY = Math.min(input.anchorY, y);
    return y - anchorY > NAV_THRESHOLD ? { navHidden: true, anchorY: y, showTop } : { navHidden: false, anchorY, showTop };
  }
  const anchorY = Math.max(input.anchorY, y);
  return anchorY - y > NAV_THRESHOLD ? { navHidden: false, anchorY: y, showTop } : { navHidden: true, anchorY, showTop };
}
