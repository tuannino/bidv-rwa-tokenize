'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { useAccount } from 'wagmi';
import { getAccountWalletAction } from '@/app/actions/account';
import type { AccountWalletView } from '@/lib/bank/account-profile.service';
import type { Result } from '@/lib/bank/result';
import { useSelectedChain } from '@/lib/chains/use-selected-chain';
import { PaymentWalletContent, type AccountWalletState } from '@/components/account/payment-wallet-content';

const AccountWalletContext = createContext<AccountWalletState | null>(null);

export function AccountWalletProvider({ children }: { children: React.ReactNode }) {
  const { chain } = useSelectedChain();
  const { address } = useAccount();
  const wallet = chain === 'mock' ? undefined : address;
  const requestKey = `${chain}|${wallet ?? ''}`;
  const [loaded, setLoaded] = useState<{ key: string; result: Result<AccountWalletView> } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getAccountWalletAction({ chain, wallet }).then((result) => {
      if (!cancelled) setLoaded({ key: requestKey, result });
    });
    return () => {
      cancelled = true;
    };
  }, [chain, wallet, requestKey]);

  const value: AccountWalletState = {
    chain,
    connected: wallet,
    result: loaded?.key === requestKey ? loaded.result : null,
  };
  return <AccountWalletContext.Provider value={value}>{children}</AccountWalletContext.Provider>;
}

export function PaymentWalletValue() {
  return <PaymentWalletContent state={useContext(AccountWalletContext)} />;
}
