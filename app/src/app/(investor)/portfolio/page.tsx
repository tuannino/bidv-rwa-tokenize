import { AppLayout } from '@/components/layout/app-layout';
import { InvestorPortfolioPage } from '@/components/pages/investor-portfolio';

export default function PortfolioPage() {
  return (
    <AppLayout breadcrumbs={[{ label: 'Nhà đầu tư' }, { label: 'Tổng quan' }]}>
      <InvestorPortfolioPage />
    </AppLayout>
  );
}
