import { ChannelGuard } from '@/components/layout/channel-guard';
import { AREA_GATES, AREA_LABELS } from '@/lib/rbac/area-gates';

export default function OpsDraftLayout({ children }: { children: React.ReactNode }) {
  return (
    <ChannelGuard channel={AREA_LABELS.draft} requireAny={AREA_GATES.draft}>
      {children}
    </ChannelGuard>
  );
}
