export function shouldRoll({ inView, opacity, reduce }: { inView: boolean; opacity: number; reduce: boolean }): boolean {
  if (reduce) return false;
  if (!inView) return true;
  return opacity < 0.05;
}

export type RollCell = { digit: number } | { char: string };

export function rollCells(text: string): RollCell[] {
  return Array.from(text, (char) => (char >= '0' && char <= '9' ? { digit: Number(char) } : { char }));
}

export function scrollDuration(distance: number): number {
  return Math.min(1000, Math.max(500, 450 + distance * 0.08));
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

export function tweenTop({ from, elapsed, duration }: { from: number; elapsed: number; duration: number }): number {
  if (elapsed >= duration) return 0;
  const t = Math.max(0, elapsed) / duration;
  return Math.max(0, from * (1 - easeInOutCubic(t)));
}
