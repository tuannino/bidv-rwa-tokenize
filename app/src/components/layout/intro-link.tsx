"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { usePublicConfig } from "@/lib/config/config-context";
import { can } from "@/lib/rbac";
import { AREA_GATES } from "@/lib/rbac/area-gates";
import { cn } from "@/lib/utils";

export function IntroLink({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const config = usePublicConfig();
  if (!AREA_GATES.investor.some((action) => can(config.role, action))) return null;
  return (
    <Link
      prefetch={false}
      href="/gioi-thieu"
      onClick={onNavigate}
      aria-label={collapsed ? "Giới thiệu dự án" : undefined}
      title={collapsed ? "Giới thiệu dự án" : undefined}
      className={cn(
        "group flex items-center gap-2 rounded-[14px] px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        collapsed && "justify-center px-0",
      )}
    >
      <span className={cn(collapsed && "sr-only")}>Giới thiệu dự án</span>
      <ArrowRight className="nudge-x size-4 text-primary/50" aria-hidden="true" />
    </Link>
  );
}
