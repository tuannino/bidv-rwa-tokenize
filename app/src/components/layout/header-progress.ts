const MIN_RANGE = 60;
const DEFAULT_RANGE = 100;
const TITLE_OFFSET = 30;
const EASE = 0.2;
const SETTLE = 0.002;

export function headerProgress({ scrollTop, range }: { scrollTop: number; range: number }): number {
  return Math.min(1, Math.max(0, scrollTop / Math.max(MIN_RANGE, range)));
}

export function progressRange(container: HTMLElement, main: Element | null): number {
  const title = main?.querySelector("h1");
  if (!title) return DEFAULT_RANGE;
  const bottom = title.getBoundingClientRect().bottom - container.getBoundingClientRect().top + container.scrollTop;
  return Math.max(MIN_RANGE, bottom - TITLE_OFFSET);
}

export function stepProgress({ current, target, reduce }: { current: number; target: number; reduce: boolean }): number {
  if (reduce) return target;
  const next = current + (target - current) * EASE;
  return Math.abs(target - next) < SETTLE ? target : next;
}
