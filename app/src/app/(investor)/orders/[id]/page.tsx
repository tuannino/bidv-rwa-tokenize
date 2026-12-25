import { AppLayout } from '@/components/layout/app-layout';
import { InvestorOrderDetailPage } from '@/components/pages/investor-order-detail';
import { ownMockWallet } from '@/lib/bank/account-profile.service';

export default async function InvestorOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const mockWallet = await ownMockWallet();
  return (
    <AppLayout
      breadcrumbs={[
        { label: 'Nhà đầu tư' },
        { label: 'Quản lý lệnh', href: '/orders' },
        { label: id.slice(0, 8) },
      ]}
    >
      <InvestorOrderDetailPage orderId={id} mockWallet={mockWallet} />
    </AppLayout>
  );
}
