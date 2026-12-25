import Link from 'next/link';
import { ShieldX } from 'lucide-react';
import { can, type Action, type Role } from '@/lib/rbac';
import { currentRole } from '@/lib/rbac/session';
import { roleHomeHref } from './role-home';

export async function ChannelGuard({
  requireAny,
  channel,
  children,
}: {
  requireAny: readonly Action[];
  channel: string;
  children: React.ReactNode;
}) {
  const role: Role = await currentRole();
  const allowed = requireAny.some((action) => can(role, action));

  if (allowed) return <>{children}</>;

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md space-y-3 rounded-lg border border-destructive/40 bg-destructive/10 p-6 text-center">
        <ShieldX className="mx-auto h-8 w-8 text-destructive" aria-hidden="true" />
        <h1 className="text-lg font-semibold">Không có quyền vào kênh {channel}</h1>
        <p className="text-sm text-muted-foreground">
          Vai trò hiện tại là <span className="font-code text-foreground">{role}</span>, không có quyền nào
          trong: <span className="font-code">{requireAny.join(', ')}</span>.
        </p>
        <p className="text-xs text-muted-foreground">
          Bấm &apos;Về trang của vai hiện tại&apos; rồi đổi vai ở đầu thanh bên (chỉ khả dụng trong PoC).
        </p>
        <Link
          prefetch={false}
          href={roleHomeHref(role)}
          className="inline-flex items-center justify-center rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium hover:bg-muted"
        >
          Về trang của vai hiện tại
        </Link>
      </div>
    </div>
  );
}
