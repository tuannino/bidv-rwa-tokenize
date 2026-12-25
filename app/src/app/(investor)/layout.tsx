import { ChannelGuard } from '@/components/layout/channel-guard';
import { AREA_GATES, AREA_LABELS } from '@/lib/rbac/area-gates';

export default function InvestorLayout({ children }: { children: React.ReactNode }) {
  return (
    <ChannelGuard channel={AREA_LABELS.investor} requireAny={AREA_GATES.investor}>
      {children}
    </ChannelGuard>
  );
}
