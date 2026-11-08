/**
 * FE-UX-08 QĐ-3, QĐ-5: hàm thuần chỉ trang giới thiệu dùng (số lăn, cuộn về đầu trang). Tách khỏi
 * `motion-math.ts` (QĐ-9) để chunk của khung không kéo theo.
 */

/** Ô số liệu có nên lăn: giảm chuyển động thì không; ô dưới mép thì lăn khi hiện; ô đang thấy chỉ lăn khi số chưa hiện. */
export function shouldRoll({ inView, opacity, reduce }: { inView: boolean; opacity: number; reduce: boolean }): boolean {
  if (reduce) return false;
  if (!inView) return true;
  return opacity < 0.05;
}

export type RollCell = { digit: number } | { char: string };

/** Tách chuỗi đã định dạng thành ô: chữ số là một cột lăn, ký tự khác (dấu chấm, phẩy) giữ nguyên. */
export function rollCells(text: string): RollCell[] {
  return Array.from(text, (char) => (char >= '0' && char <= '9' ? { digit: Number(char) } : { char }));
}

/** Thời lượng (ms) cuộn về đầu trang theo quãng đường, trong 500 đến 1000 ms. */
export function scrollDuration(distance: number): number {
  return Math.min(1000, Math.max(500, 450 + distance * 0.08));
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/** Vị trí cuộn sau `elapsed` ms của một lần về đầu trang từ `from`; hết thời lượng thì đúng 0. */
export function tweenTop({ from, elapsed, duration }: { from: number; elapsed: number; duration: number }): number {
  if (elapsed >= duration) return 0;
  const t = Math.max(0, elapsed) / duration;
  return Math.max(0, from * (1 - easeInOutCubic(t)));
}
