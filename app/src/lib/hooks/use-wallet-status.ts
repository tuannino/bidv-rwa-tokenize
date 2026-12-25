'use client';

import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { useAccount, useConfig, useDisconnect, useSwitchChain } from 'wagmi';
import { CHAINS } from '@bidv/shared';
import { useSelectedChain } from '@/lib/chains/use-selected-chain';
import {
  getInjectedProviderServerSnapshot,
  getInjectedProviderSnapshot,
  subscribeInjectedProvider,
} from '@/lib/wallet/injected-provider';
import { describeSwitchError } from '@/lib/wallet/switch-error';
import {
  blockedSigningReason,
  canSignWith,
  chainIdToSwitchTo,
  resolveWalletStatus,
  type WalletStatus,
} from '@/lib/wallet/wallet-status';
import { useIsMounted } from './use-is-mounted';

export type { WalletStatus } from '@/lib/wallet/wallet-status';

export interface UseWalletStatusResult {
  status: WalletStatus;
  canSign: boolean;
  blockedReason: string | null;
  switchToExpected: () => Promise<void>;
  switching: boolean;
  switchError: string | null;
  disconnect: () => void;
}

export function useWalletStatus(): UseWalletStatusResult {
  const mounted = useIsMounted();
  const { chain: appChain } = useSelectedChain();
  const config = useConfig();
  const { switchChainAsync, isPending: switching } = useSwitchChain();
  const { disconnect } = useDisconnect();

  const { address, chainId: walletChainId, isConnected, isReconnecting, isConnecting } = useAccount();

  const hasInjectedProvider = useSyncExternalStore(
    subscribeInjectedProvider,
    getInjectedProviderSnapshot,
    getInjectedProviderServerSnapshot,
  );

  const situationKey = `${appChain}|${address ?? ''}|${walletChainId ?? ''}`;
  const [switchFailure, setSwitchFailure] = useState<{ key: string; message: string } | null>(null);
  const switchError = switchFailure?.key === situationKey ? switchFailure.message : null;

  const status = useMemo(
    () =>
      resolveWalletStatus({
        mounted,
        appChain,
        hasInjectedProvider,
        isConnected,
        isReconnecting: isReconnecting || isConnecting,
        address,
        walletChainId,
      }),
    [
      mounted,
      appChain,
      hasInjectedProvider,
      isConnected,
      isReconnecting,
      isConnecting,
      address,
      walletChainId,
    ],
  );

  const switchToExpected = useCallback(async () => {
    const targetChainId = chainIdToSwitchTo(status);
    if (targetChainId === undefined) return;

    const configured = config.chains.find((candidate) => candidate.id === targetChainId);
    const info = Object.values(CHAINS).find((candidate) => candidate.chainId === targetChainId);
    const targetLabel = info?.label ?? `chain ID ${targetChainId}`;

    if (!configured || !info) {
      setSwitchFailure({
        key: situationKey,
        message: `Mạng ${targetLabel} chưa có trong cấu hình ví của ứng dụng, chưa chuyển được.`,
      });
      return;
    }

    setSwitchFailure(null);
    try {
      await switchChainAsync({
        chainId: configured.id,
        addEthereumChainParameter: {
          chainName: info.label,
          nativeCurrency: info.nativeCurrency,
          rpcUrls: [configured.rpcUrls.default.http[0]],
          blockExplorerUrls: info.explorerBaseUrl ? [info.explorerBaseUrl] : undefined,
        },
      });
    } catch (error) {
      setSwitchFailure({ key: situationKey, message: describeSwitchError(error, targetLabel) });
    }
  }, [config.chains, situationKey, status, switchChainAsync]);

  return {
    status,
    canSign: canSignWith(status),
    blockedReason: blockedSigningReason(status),
    switchToExpected,
    switching,
    switchError,
    disconnect,
  };
}
