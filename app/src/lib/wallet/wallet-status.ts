import { CHAINS, CHAIN_ORDER, type ChainKey } from '@bidv/shared';

export const WALLET_CHAIN_KEYS: readonly ChainKey[] = CHAIN_ORDER.filter(
  (key) => CHAINS[key].family === 'evm' && CHAINS[key].chainId !== undefined,
);

export const ALLOWED_CHAIN_IDS: readonly number[] = WALLET_CHAIN_KEYS.map(
  (key) => CHAINS[key].chainId!,
);

export function chainKeyOfChainId(chainId: number | undefined): ChainKey | undefined {
  if (chainId === undefined) return undefined;
  return WALLET_CHAIN_KEYS.find((key) => CHAINS[key].chainId === chainId);
}

export function chainIdLabel(chainId: number): string {
  const key = chainKeyOfChainId(chainId);
  return key ? CHAINS[key].label : `mạng lạ (chain ID ${chainId})`;
}

export type WalletStatus =
  | { kind: 'loading' }
  | { kind: 'mock' }
  | { kind: 'unsupported-chain'; appChainKey: ChainKey; appChain: string }
  | { kind: 'no-provider' }
  | { kind: 'disconnected' }
  | { kind: 'wrong-chain'; current: number; expected: number; expectedLabel: string }
  | {
      kind: 'chain-mismatch';
      walletChain: string;
      appChain: string;
      walletChainKey: ChainKey;
      appChainKey: ChainKey;
      expected: number;
    }
  | { kind: 'ready'; address: `0x${string}`; chainKey: ChainKey };

export type WalletStatusKind = WalletStatus['kind'];

export interface WalletStatusInput {
  mounted: boolean;
  appChain: ChainKey;
  hasInjectedProvider: boolean;
  isConnected: boolean;
  isReconnecting?: boolean;
  address?: `0x${string}`;
  walletChainId?: number;
}

export function resolveWalletStatus(input: WalletStatusInput): WalletStatus {
  const { mounted, appChain, hasInjectedProvider, isConnected, address, walletChainId } = input;

  if (!mounted) return { kind: 'loading' };

  const appInfo = CHAINS[appChain];

  if (appInfo.family === 'mock') return { kind: 'mock' };

  if (appInfo.family !== 'evm' || appInfo.chainId === undefined) {
    return { kind: 'unsupported-chain', appChainKey: appChain, appChain: appInfo.label };
  }

  if (input.isReconnecting) return { kind: 'loading' };

  if (!hasInjectedProvider && !isConnected) return { kind: 'no-provider' };

  if (!isConnected || !address) return { kind: 'disconnected' };

  const expected = appInfo.chainId;

  const walletChainKey = chainKeyOfChainId(walletChainId);
  if (walletChainId === undefined || walletChainKey === undefined) {
    return {
      kind: 'wrong-chain',
      current: walletChainId ?? 0,
      expected,
      expectedLabel: appInfo.label,
    };
  }

  if (walletChainId !== expected) {
    return {
      kind: 'chain-mismatch',
      walletChain: CHAINS[walletChainKey].label,
      appChain: appInfo.label,
      walletChainKey,
      appChainKey: appChain,
      expected,
    };
  }

  return { kind: 'ready', address, chainKey: appChain };
}

export function canSignWith(status: WalletStatus): boolean {
  return status.kind === 'ready' || status.kind === 'mock';
}

export function blockedSigningReason(status: WalletStatus): string | null {
  switch (status.kind) {
    case 'ready':
    case 'mock':
      return null;
    case 'loading':
      return 'Đang kiểm tra ví, vui lòng chờ.';
    case 'unsupported-chain':
      return `Ví trình duyệt chưa hỗ trợ mạng ${status.appChain}. Hãy chọn mạng khác ở ô Chain phía trên.`;
    case 'no-provider':
      return 'Chưa có ví nào trong trình duyệt. Cài ví rồi tải lại trang.';
    case 'disconnected':
      return 'Chưa kết nối ví. Bấm Kết nối ví để tiếp tục.';
    case 'wrong-chain':
      return `Ví đang ở ${chainIdLabel(status.current)}, cần chuyển sang ${status.expectedLabel}.`;
    case 'chain-mismatch':
      return `Ví đang ở ${status.walletChain} còn trang đang xem ${status.appChain}. Hai bên phải cùng một mạng.`;
  }
}

export function chainIdToSwitchTo(status: WalletStatus): number | undefined {
  if (status.kind === 'wrong-chain') return status.expected;
  if (status.kind === 'chain-mismatch') return status.expected;
  return undefined;
}
