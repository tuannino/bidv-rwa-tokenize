'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink, Loader2, LogOut, Wallet } from 'lucide-react';
import { CHAINS, explorerAddressUrl, type ChainKey } from '@bidv/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardTitleIcon } from '@/components/ui/card';
import { Kpi } from '@/components/ui/kpi';
import { useNativeBalance } from '@/lib/hooks/use-native-balance';
import { shortenAddress } from '@/lib/wallet/format';

const ON_TILE =
  'border-transparent bg-(--tile-hl-chip) text-(--tile-hl-ink) hover:bg-(--tile-hl-chip) hover:opacity-90';

export interface WalletStatusCardProps {
  address: `0x${string}`;
  chainKey: ChainKey;
  onDisconnect: () => void;
}

export function WalletStatusCard({ address, chainKey, onDisconnect }: WalletStatusCardProps) {
  const info = CHAINS[chainKey];
  const balance = useNativeBalance(address);

  const explorerUrl = explorerAddressUrl(chainKey, address);

  return (
    <div className="grid gap-6 min-[1100px]:grid-cols-12">
      <Card tone="hl" className="[--card:var(--tile-hl-chip)] [--border:var(--tile-hl-chip)] min-[1100px]:col-span-7">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle role="heading" aria-level={2} className="flex items-center gap-2.5 text-base">
              <CardTitleIcon>
                <Wallet />
              </CardTitleIcon>
              Ví đã kết nối
            </CardTitle>
            <Badge variant="outline">{info.label}</Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Địa chỉ ví</div>
            <span className="block font-code text-3xl font-semibold break-all" title={address}>
              {shortenAddress(address)}
            </span>
            <span className="sr-only">Địa chỉ đầy đủ: {address}</span>

            <div className="flex flex-wrap items-center gap-2">
              <CopyAddressButton address={address} />

              {explorerUrl && (
                <Button
                  render={
                    <a href={explorerUrl} target="_blank" rel="noreferrer noopener">
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Xem trên {info.explorerName ?? 'explorer'}
                      <span className="sr-only">(mở tab mới)</span>
                    </a>
                  }
                  variant="outline"
                  size="sm"
                  className={ON_TILE}
                />
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <p className="text-xs text-muted-foreground">
              Số WPT đang giữ xem ở trang Tổng quan.
            </p>
            <Button onClick={onDisconnect} variant="outline" size="sm" className={ON_TILE}>
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Ngắt kết nối
            </Button>
          </div>
        </CardContent>
      </Card>

      <Kpi
        tone="gold"
        className="min-[1100px]:col-span-5"
        label={<>Số dư {info.nativeCurrency?.symbol ?? 'đồng bản địa'}</>}
        value={
          balance.loading ? (
            <span className="inline-flex items-center gap-1.5 text-base">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              đang đọc…
            </span>
          ) : balance.amount ? (
            balance.amount
          ) : (
            'chưa có'
          )
        }
        unit={!balance.loading && balance.amount ? balance.symbol : undefined}
      >
        {balance.error && <p className="mt-2 text-xs text-bad-ink">{balance.error}</p>}

        <p className="mt-2 text-xs text-muted-foreground">
          Đây là đồng của {info.label} dùng để trả phí giao dịch, không phải VNDB và không phải
          tiền thật.
        </p>
      </Kpi>
    </div>
  );
}

function CopyAddressButton({ address }: { address: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setState('copied');
    } catch {
      setState('failed');
    }
    window.setTimeout(() => setState('idle'), 2000);
  };

  return (
    <Button
      onClick={() => void copy()}
      variant="outline"
      size="sm"
      className={ON_TILE}
      aria-label={`Sao chép địa chỉ ví ${address}`}
    >
      {state === 'copied' ? (
        <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span role="status">
        {state === 'copied' ? 'Đã sao chép' : state === 'failed' ? 'Chưa sao chép được' : 'Sao chép'}
      </span>
    </Button>
  );
}
