import { ChannelGuard } from '@/components/layout/channel-guard';
import { AREA_GATES, AREA_LABELS } from '@/lib/rbac/area-gates';

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  return (
    <ChannelGuard channel={AREA_LABELS.seller} requireAny={AREA_GATES.seller}>
      {children}
    </ChannelGuard>
  );
}
