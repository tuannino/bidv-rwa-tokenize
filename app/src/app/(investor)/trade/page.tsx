import { AppLayout } from '@/components/layout/app-layout';
import { InvestorTradePage } from '@/components/pages/investor-trade';
import { ownMockWallet } from '@/lib/bank/account-profile.service';

export default async function TradePage() {
  const mockWallet = await ownMockWallet();

  return (
    <AppLayout breadcrumbs={[{ label: 'Nhà đầu tư' }, { label: 'Giao dịch token' }]}>
      <InvestorTradePage mockWallet={mockWallet} />
    </AppLayout>
  );
}
