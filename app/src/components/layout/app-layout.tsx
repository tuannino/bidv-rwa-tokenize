import type { ChainKey } from "@bidv/shared";
import { getCustodyStateForLayout } from "@/lib/bank/custody.service";
import { can } from "@/lib/rbac";
import { canMintDemoPayment } from "@/lib/rbac/demo-payment";
import { currentRole } from "@/lib/rbac/session";
import { pendingWorkCounts } from "@/lib/nav/pending-work";
import { BidvLogo } from "@/components/bidv-logo";
import { Sidebar } from "./sidebar";
import { Header, ShellMain } from "./header";
import { TopBanner } from "./top-banner";
import { NAV_BY_ROLE, withHiddenOps } from "./nav-config";
import type { CustodyToggleState } from "./custody-toggle";

async function custodyToggleState(): Promise<CustodyToggleState> {
  const state = await getCustodyStateForLayout();
  return {
    enabled: state.enabled,
    configured: state.configured,
    unreadable: state.unreadable,
    scope: state.scope.ok
      ? { ok: true, chains: Object.keys(state.scope.chainAssets) as ChainKey[] }
      : { ok: false },
  };
}

interface AppLayoutProps {
  children: React.ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
}

export async function AppLayout({ children, breadcrumbs }: AppLayoutProps) {
  const role = await currentRole();
  const [pendingWork, custody] = await Promise.all([
    pendingWorkCounts(),
    can(role, "custody:toggle") ? custodyToggleState() : null,
  ]);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar
        nav={withHiddenOps(NAV_BY_ROLE[role], {
          demoPayment: canMintDemoPayment(role),
          walletBinding: can(role, "investor:whitelist"),
        })}
        pendingWork={pendingWork}
        custody={custody}
        logo={<BidvLogo variant="full" />}
        logoMark={<BidvLogo variant="icon" />}
      />
      <div tabIndex={-1} className="shell-scroller relative flex min-w-0 flex-1 flex-col overflow-y-auto outline-none">
        <TopBanner />
        <Header breadcrumbs={breadcrumbs} logo={<BidvLogo variant="compact" />} />
        <ShellMain>{children}</ShellMain>
      </div>
    </div>
  );
}
