const GLOBAL_KEY = '__bidvMemoryStores__';

type Namespaces = Record<string, unknown>;

function namespaces(): Namespaces {
  const holder = globalThis as typeof globalThis & { [GLOBAL_KEY]?: Namespaces };
  holder[GLOBAL_KEY] ??= {};
  return holder[GLOBAL_KEY];
}

export function memoryState<T extends object>(namespace: string, init: () => T): T {
  const all = namespaces();
  all[namespace] ??= init();
  return all[namespace] as T;
}

export function resetMemoryStores(): void {
  const holder = globalThis as typeof globalThis & { [GLOBAL_KEY]?: Namespaces };
  delete holder[GLOBAL_KEY];
}
