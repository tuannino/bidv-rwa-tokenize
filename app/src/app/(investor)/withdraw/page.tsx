import { AppLayout } from '@/components/layout/app-layout';
import { InvestorWithdrawPage } from '@/components/pages/investor-withdraw';
import { ownMockWallet } from '@/lib/bank/account-profile.service';

export default async function InvestorWithdraw() {
  const mockWallet = await ownMockWallet();

  return (
    <AppLayout breadcrumbs={[{ label: 'Nhà đầu tư' }, { label: 'Rút VNDB' }]}>
      <InvestorWithdrawPage mockWallet={mockWallet} />
    </AppLayout>
  );
}
