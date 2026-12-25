import { ChannelGuard } from '@/components/layout/channel-guard';
import { AREA_GATES, AREA_LABELS } from '@/lib/rbac/area-gates';

export default function WalletLayout({ children }: { children: React.ReactNode }) {
  return (
    <ChannelGuard channel={AREA_LABELS.wallet} requireAny={AREA_GATES.wallet}>
      {children}
    </ChannelGuard>
  );
}
