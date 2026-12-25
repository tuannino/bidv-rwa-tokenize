'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAccount } from 'wagmi';
import { Wallet } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle, CardTitleIcon } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useSelectedChain } from '@/lib/chains/use-selected-chain';
import { getPortfolioAction } from '@/app/actions/portfolio';
import type { PortfolioView } from '@/lib/bank/portfolio.service';
import { OnChainBadge } from './mock-badge';
import { WalletNotBoundNotice } from './wallet-not-bound-notice';
import { AssetHoldings } from './asset-holdings';

export function AssetSummary() {
  const { address, isConnected } = useAccount();
  const { chain } = useSelectedChain();

  const requestKey = `${chain}|${address ?? ''}`;
  const [loaded, setLoaded] = useState<{
    key: string;
    data: PortfolioView | null;
    error: string | null;
    notBound: boolean;
  } | null>(null);

  useEffect(() => {
    if (!address) return;

    let cancelled = false;

    void getPortfolioAction({ chain, wallet: address }).then((result) => {
      if (cancelled) return;
      setLoaded(
        result.ok
          ? { key: requestKey, data: result.data, error: null, notBound: false }
          : { key: requestKey, data: null, error: result.error, notBound: result.code === 'WALLET_NOT_BOUND' },
      );
    });

    return () => {
      cancelled = true;
    };
  }, [requestKey, address, chain]);

  const fresh = loaded?.key === requestKey ? loaded : null;
  const data = fresh?.data ?? null;
  const error = fresh?.error ?? null;
  const loading = fresh === null;

  return (
    <Card tone="hl" className="[--card:var(--tile-hl-chip)] [--border:var(--tile-hl-chip)]">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle role="heading" aria-level={2} className="flex items-center gap-2.5 text-base">
            <CardTitleIcon>
              <Wallet />
            </CardTitleIcon>
            Tài sản đã đầu tư
          </CardTitle>
          <OnChainBadge />
        </div>
      </CardHeader>

      <CardContent>
        {!isConnected || !address ? (
          <EmptyState icon={<Wallet />}>
            <p className="font-medium text-foreground">Chưa kết nối ví</p>
            <p className="mx-auto mt-1 max-w-xs text-xs text-muted-foreground">
              Kết nối ví ở góc trên phải, hoặc mở{' '}
              <Link prefetch={false} href="/wallet" className="text-primary underline-offset-4 hover:underline">
                Ví của tôi
              </Link>{' '}
              để xem hướng dẫn, để biết số lượng WPT đang giữ và giá trị quy đổi.
            </p>
          </EmptyState>
        ) : loading ? (
          <EmptyState loading>Đang đọc số dư từ chuỗi…</EmptyState>
        ) : fresh?.notBound ? (
          <WalletNotBoundNotice wallet={address} />
        ) : error ? (
          <Alert tone="bad">{error}</Alert>
        ) : data ? (
          <AssetHoldings data={data} />
        ) : null}
      </CardContent>
    </Card>
  );
}
