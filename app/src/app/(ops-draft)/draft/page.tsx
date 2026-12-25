import { AppLayout } from '@/components/layout/app-layout';
import { DraftPage } from '@/components/pages/draft';

export default function Draft() {
  return (
    <AppLayout breadcrumbs={[{ label: 'Vận hành' }, { label: 'Lập lệnh' }]}>
      <DraftPage />
    </AppLayout>
  );
}
