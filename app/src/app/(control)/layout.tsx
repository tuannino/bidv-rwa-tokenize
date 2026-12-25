import { ChannelGuard } from '@/components/layout/channel-guard';
import { AREA_GATES, AREA_LABELS } from '@/lib/rbac/area-gates';

export default function ControlLayout({ children }: { children: React.ReactNode }) {
  return (
    <ChannelGuard channel={AREA_LABELS.approval} requireAny={AREA_GATES.approval}>
      {children}
    </ChannelGuard>
  );
}
