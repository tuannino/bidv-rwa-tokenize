'use client';

import { useTransition } from 'react';
import { UserCog } from 'lucide-react';
import { setChannel } from '@/app/actions/session';
import { usePublicConfig } from '@/lib/config/config-context';
import { CHANNELS, SAMPLE_ACCOUNTS, type Channel } from '@/lib/session/channel';

const LABELS: Record<Channel, string> = {
  investor: 'Nhà đầu tư',
  seller: 'Người bán',
  teller: 'Giao dịch viên',
  controller: 'Kiểm soát viên',
};

export function ChannelSwitcher({
  collapsed = false,
  onExpand,
}: {
  collapsed?: boolean;
  onExpand?: () => void;
}) {
  const config = usePublicConfig();
  const [pending, startTransition] = useTransition();
  const current = `${LABELS[config.channel]}, ${SAMPLE_ACCOUNTS[config.channel]}`;

  return (
    <div>
      {collapsed && (
        <button
          type="button"
          title={current}
          aria-label={`Vai trò: ${current}. Mở rộng thanh bên để đổi`}
          onClick={onExpand}
          className="mx-auto flex size-10 items-center justify-center rounded-full bg-sidebar-accent text-sidebar-foreground hover:bg-muted"
        >
          <UserCog className="size-4" aria-hidden="true" />
        </button>
      )}
      <div className={collapsed ? "sr-only" : "space-y-1"}>
        <label
          htmlFor="channel-switcher"
          className="flex items-center gap-1.5 text-xs text-muted-foreground"
          title="Chọn vai trò đang giả lập: chỉ dùng để demo, không phải xác thực thật"
        >
          <UserCog className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Vai trò</span>
        </label>

        <select
          id="channel-switcher"
          value={config.channel}
          disabled={pending}
          onChange={(event) => {
            const next = event.target.value as Channel;
            startTransition(() => setChannel(next));
          }}
          className="h-9 w-full rounded-full border border-border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          {CHANNELS.map((channel) => (
            <option key={channel} value={channel}>
              {LABELS[channel]} ({SAMPLE_ACCOUNTS[channel]})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
