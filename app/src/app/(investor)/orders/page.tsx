import { AppLayout } from '@/components/layout/app-layout';
import { InvestorOrdersPage } from '@/components/pages/investor-orders';
import { ownMockWallet } from '@/lib/bank/account-profile.service';

export default async function InvestorOrders() {
  const mockWallet = await ownMockWallet();

  return (
    <AppLayout breadcrumbs={[{ label: 'Nhà đầu tư' }, { label: 'Quản lý lệnh' }]}>
      <InvestorOrdersPage mockWallet={mockWallet} />
    </AppLayout>
  );
}
