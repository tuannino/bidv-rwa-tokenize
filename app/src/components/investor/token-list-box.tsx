'use client';

import Link from 'next/link';
import { ChevronRight, Wind } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardTitleIcon } from '@/components/ui/card';
import { UnverifiedNote } from '@/components/ui/unverified-note';
import { useSelectedChain } from '@/lib/chains/use-selected-chain';
import {
  MOCK_PROJECTS,
  MOCK_WIND_STATS,
  PROJECT_STATUS_LABELS,
  REGION_LABELS,
} from '@/lib/mock-data';
import { OnChainBadge } from './mock-badge';
import { projectNameView } from './token-summary-state';
import { useTokenSummary } from './use-token-summary';

export function TokenListBox() {
  const { chain } = useSelectedChain();
  const { fresh } = useTokenSummary(chain);

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2} className="flex items-center gap-2.5 text-base">
          <CardTitleIcon>
            <Wind />
          </CardTitleIcon>
          Token dự án điện gió
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-1">
        {MOCK_PROJECTS.map((project) => (
          <Link prefetch={false}
            key={project.id}
            href={`/tokens/${project.tokenSymbol}`}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[18px] px-4 py-3 transition-colors hover:bg-muted/60 min-[640px]:flex-nowrap"
          >
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-primary">
              <Wind className="size-5" />
            </span>
            <div className="min-w-0 flex-1 basis-[calc(100%-3.5rem)] min-[640px]:basis-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  {project.tokenSymbol}
                </span>
                {project.onChain ? (
                  <OnChainBadge />
                ) : (
                  <UnverifiedNote title="Dự án chưa triển khai token trên chuỗi" />
                )}
              </div>
              <ProjectName name={project.name} onChain={project.onChain} view={projectNameView(fresh, project.name)} />
              <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                {REGION_LABELS[project.region]}, {PROJECT_STATUS_LABELS[project.status]}
                <UnverifiedNote />
              </div>
            </div>

            <div className="ml-14 shrink-0 min-[640px]:ml-0 min-[640px]:text-right">
              <div className="flex items-center gap-1.5 min-[640px]:justify-end">
                <span className="tabular-nums text-sm font-semibold text-foreground">
                  {project.onChain
                    ? MOCK_WIND_STATS.whitelistedInvestors.toLocaleString('vi-VN')
                    : '–'}
                </span>
                {project.onChain && <UnverifiedNote title="Chưa đếm được người nắm giữ thật" />}
              </div>
              <div className="text-xs text-muted-foreground">nhà đầu tư nắm giữ</div>
            </div>

            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

function ProjectName({
  name,
  onChain,
  view,
}: {
  name: string;
  onChain: boolean;
  view: { text: string; unverified: boolean };
}) {
  if (!onChain) return <div className="truncate text-sm text-muted-foreground">{name}</div>;
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
      <span className="truncate">{view.text}</span>
      {view.unverified && <UnverifiedNote title="Tên mẫu, chưa đọc được tên dự án trong hệ thống" />}
    </div>
  );
}
