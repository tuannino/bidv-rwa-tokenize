import type { TokenSummary } from '@/lib/bank/portfolio.service';

type ActionResult = { ok: true; data: TokenSummary } | { ok: false; error: string };
export type Loaded = { key: string; data: TokenSummary | null; error: string | null };

export const LOAD_FAILED = 'Chưa đọc được thông tin token, thử tải lại trang.';

const inflight = new Map<string, Promise<unknown>>();

export function shareInflight<T>(key: string, run: () => Promise<T>): Promise<T> {
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const started = run().finally(() => inflight.delete(key));
  inflight.set(key, started);
  return started;
}

export async function loadTokenSummary(chain: string, call: (chain: string) => Promise<ActionResult>): Promise<Loaded> {
  try {
    const result = await shareInflight(`token-summary:${chain}`, () => call(chain));
    return result.ok ? { key: chain, data: result.data, error: null } : { key: chain, data: null, error: result.error };
  } catch {
    return { key: chain, data: null, error: LOAD_FAILED };
  }
}

export function freshFor(chain: string, loaded: Loaded | null): Loaded | null {
  return loaded?.key === chain ? loaded : null;
}

export function projectNameView(fresh: Loaded | null, sampleName: string): { text: string; unverified: boolean } {
  const name = fresh?.data?.projectName;
  return name ? { text: name, unverified: false } : { text: sampleName, unverified: true };
}
