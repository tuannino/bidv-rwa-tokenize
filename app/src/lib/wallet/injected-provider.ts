'use client';

let announced = false;

const listeners = new Set<() => void>();

let subscriberCount = 0;

function handleAnnounce() {
  if (announced) return;
  announced = true;
  for (const listener of listeners) listener();
}

function readWindowEthereum(): boolean {
  if (typeof window === 'undefined') return false;
  return (window as Window & { ethereum?: unknown }).ethereum !== undefined;
}

export function subscribeInjectedProvider(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange);

  if (subscriberCount === 0 && typeof window !== 'undefined') {
    window.addEventListener('eip6963:announceProvider', handleAnnounce);
    window.dispatchEvent(new Event('eip6963:requestProvider'));
  }
  subscriberCount += 1;

  return () => {
    listeners.delete(onStoreChange);
    subscriberCount -= 1;
    if (subscriberCount === 0 && typeof window !== 'undefined') {
      window.removeEventListener('eip6963:announceProvider', handleAnnounce);
    }
  };
}

export function getInjectedProviderSnapshot(): boolean {
  return announced || readWindowEthereum();
}

export function getInjectedProviderServerSnapshot(): boolean {
  return false;
}
