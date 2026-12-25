import Link from 'next/link';
import type { ChainKey } from '@bidv/shared';
import { Badge } from '@/components/ui/badge';
import type { AccountWalletView } from '@/lib/bank/account-profile.service';
import type { Result } from '@/lib/bank/result';

export interface AccountWalletState {
  chain: ChainKey;
  connected: string | undefined;
  result: Result<AccountWalletView> | null;
}

export function PaymentWalletContent({ state }: { state: AccountWalletState | null }) {
  if (!state) return <span className="text-muted-foreground">Đang đọc…</span>;
  if (state.chain !== 'mock' && !state.connected) {
    return (
      <span className="text-muted-foreground">
        Chưa kết nối ví.{' '}
        <Link href="/wallet" prefetch={false} className="text-primary underline-offset-4 hover:underline">
          Kết nối ví
        </Link>
      </span>
    );
  }
  if (!state.result) return <span className="text-muted-foreground">Đang đọc…</span>;
  if (!state.result.ok) return <span className="text-bad-ink">{state.result.error}</span>;
  const { wallet, bound } = state.result.data;
  if (!wallet) return <span className="text-muted-foreground">Chưa kết nối ví.</span>;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="break-all font-code text-xs" data-payment-wallet>{wallet}</span>
      <Badge variant={bound ? 'ok' : 'bad'} data-wallet-bound={bound}>
        {bound ? 'Đã định danh' : 'Ví chưa được định danh'}
      </Badge>
    </span>
  );
}
