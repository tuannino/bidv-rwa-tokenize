import { AppLayout } from '@/components/layout/app-layout';
import { WalletConnectPage } from '@/components/pages/wallet-connect';

export default function WalletPage() {
  return (
    <AppLayout breadcrumbs={[{ label: 'Nhà đầu tư' }, { label: 'Ví của tôi' }]}>
      <WalletConnectPage />
    </AppLayout>
  );
}
