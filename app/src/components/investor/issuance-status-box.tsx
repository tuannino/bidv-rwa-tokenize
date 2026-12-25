'use client';

import { Gauge } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardTitleIcon } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { UnverifiedNote } from '@/components/ui/unverified-note';
import { useSelectedChain } from '@/lib/chains/use-selected-chain';
import { MOCK_PROJECTS, PROJECT_STATUS_LABELS } from '@/lib/mock-data';
import { OnChainBadge } from './mock-badge';
import { useTokenSummary } from './use-token-summary';

const nf = (value: string) => {
  try {
    return BigInt(value).toLocaleString('vi-VN');
  } catch {
    return value;
  }
};

const ON_CHAIN_PROJECT = MOCK_PROJECTS.find((project) => project.onChain);

export function IssuanceStatusBox() {
  const { chain } = useSelectedChain();
  const { data, error, loading } = useTokenSummary(chain);

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2} className="flex items-center gap-2.5 text-base">
          <CardTitleIcon>
            <Gauge />
          </CardTitleIcon>
          Trạng thái phát hành
        </CardTitle>
      </CardHeader>

      <CardContent>
        {loading ? (
          <EmptyState loading>Đang đọc thông số token…</EmptyState>
        ) : error ? (
          <Alert tone="bad">{error}</Alert>
        ) : data ? (
          <>
            <dl className="divide-y divide-border text-sm">
              <Row label="Ký hiệu token" badge={<OnChainBadge />}>
                <span className="font-semibold">{data.symbol}</span>
              </Row>

              <Row label="Tổng cung đã phát hành" badge={<OnChainBadge />}>
                <span className="tabular-nums font-semibold">{nf(data.totalSupply)}</span>
              </Row>

              <Row label="Giá phát hành">
                <span className="tabular-nums font-semibold">
                  {nf(data.issuePriceVnd)} ₫
                </span>
              </Row>

              <Row label="Dự án">
                <span className="text-right">{data.projectName ?? 'Chưa đọc được'}</span>
              </Row>
              {ON_CHAIN_PROJECT && (
                <Row label="Trạng thái vận hành" badge={<UnverifiedNote />}>
                  <Badge variant="info">{PROJECT_STATUS_LABELS[ON_CHAIN_PROJECT.status]}</Badge>
                </Row>
              )}
            </dl>

            <Alert tone="info" className="mt-3">
              Chưa có thị trường thứ cấp nên không có giá giao dịch, biến động giá hay khối
              lượng. Giá phát hành là điều khoản của đợt phát hành, không phải giá thị trường.
            </Alert>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Row({
  label,
  badge,
  children,
}: {
  label: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <dt className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
        {label}
        {badge}
      </dt>
      <dd className="text-right font-semibold text-foreground">{children}</dd>
    </div>
  );
}
