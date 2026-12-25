export type RevealKind = 'lift' | 'gust' | 'title';

const KINDS: readonly RevealKind[] = ['lift', 'gust', 'title'];

const MAX_DELAY = 0.6;

export function isBelowFold({ top, viewportHeight }: { top: number; viewportHeight: number }): boolean {
  return top >= viewportHeight;
}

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

export function revealKind({ declared, isKpi }: { declared: string | null | undefined; isKpi: boolean }): RevealKind {
  if (declared && (KINDS as readonly string[]).includes(declared)) return declared as RevealKind;
  return isKpi ? 'gust' : 'lift';
}
