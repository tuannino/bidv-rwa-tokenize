'use client';

import { useBalance } from 'wagmi';
import { formatNativeAmount } from '@/lib/wallet/format';

export interface NativeBalanceView {
  amount: string | null;
  symbol: string | null;
  loading: boolean;
  error: string | null;
}

export function useNativeBalance(address: `0x${string}` | undefined): NativeBalanceView {
  const { data, isLoading, error } = useBalance({
    address,
    query: { enabled: address !== undefined },
  });

  return {
    amount: data ? formatNativeAmount(data.value, data.decimals) : null,
    symbol: data?.symbol ?? null,
    loading: address !== undefined && isLoading,
    error: error ? 'Chưa đọc được số dư, có thể node của mạng này chưa chạy.' : null,
  };
}
