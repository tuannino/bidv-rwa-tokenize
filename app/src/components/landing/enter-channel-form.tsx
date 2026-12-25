import { setChannel } from '@/app/actions/session';
import type { Channel } from '@/lib/session/channel';

export function EnterChannelForm({
  channel,
  className,
  children,
}: {
  channel: Channel;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <form action={setChannel.bind(null, channel)} className={className}>
      {children}
    </form>
  );
}
