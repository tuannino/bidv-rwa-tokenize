/**
 * FE-UX-08 QĐ-1: hàm thuần của hiện dần khi cuộn (dùng chung cho màn có khung và trang giới thiệu).
 * Hàm chỉ trang giới thiệu dùng nằm ở `landing-motion.ts` (QĐ-9), để khung không kéo theo.
 */

export type RevealKind = 'lift' | 'gust' | 'title';

const KINDS: readonly RevealKind[] = ['lift', 'gust', 'title'];

/** Trễ tối đa (giây) của một đích trong đợt (bản chốt `ui.js:320`, giảm trần). */
const MAX_DELAY = 0.6;

/** Đích nằm hẳn dưới mép dưới khung nhìn (người dùng chưa thấy) thì mới được ẩn chờ hiện. */
export function isBelowFold({ top, viewportHeight }: { top: number; viewportHeight: number }): boolean {
  return top >= viewportHeight;
}

/**
 * Trễ (giây) của đích thứ `index` trong một đợt cùng giao khung nhìn, đã sắp theo `top` rồi `left`;
 * `t0` là `top` của đích đầu đợt.
 */
export function revealDelay({
  left,
  top,
  t0,
  vw,
  vh,
  index,
}: {
  left: number;
  top: number;
  t0: number;
  vw: number;
  vh: number;
  index: number;
}): number {
  return Math.min(MAX_DELAY, 0.06 + (left / vw) * 0.32 + ((top - t0) / vh) * 0.5 + index * 0.03);
}

/** Kiểu vào: giá trị `data-reveal` nếu hợp lệ; không thì ô số liệu là `gust`, còn lại `lift`. */
export function revealKind({ declared, isKpi }: { declared: string | null | undefined; isKpi: boolean }): RevealKind {
  if (declared && (KINDS as readonly string[]).includes(declared)) return declared as RevealKind;
  return isKpi ? 'gust' : 'lift';
}
