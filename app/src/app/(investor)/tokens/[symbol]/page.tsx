import { notFound } from 'next/navigation';
import { AppLayout } from '@/components/layout/app-layout';
import { InvestorTokenDetailPage } from '@/components/pages/investor-token-detail';
import { findProjectBySymbol } from '@/lib/mock-data';
import { readTokenTerms } from '@/lib/store/config-values';
import { ownMockWallet } from '@/lib/bank/account-profile.service';

export default async function TokenDetailRoute({
  params,
}: {
  params: Promise<{ symbol: string }>;
}) {
  const { symbol } = await params;
  const project = findProjectBySymbol(symbol);

  if (!project) notFound();
  const terms = await readTokenTerms();
  const mockWallet = await ownMockWallet();

  return (
    <AppLayout
      breadcrumbs={[
        { label: 'Nhà đầu tư' },
        { label: 'Tổng quan', href: '/portfolio' },
        { label: project.tokenSymbol },
      ]}
    >
      <InvestorTokenDetailPage project={project} terms={terms} mockWallet={mockWallet} />
    </AppLayout>
  );
}
