import { AppLayout } from '@/components/layout/app-layout';
import { ApprovalsPage } from '@/components/pages/approvals';

export default function Approvals() {
  return (
    <AppLayout breadcrumbs={[{ label: 'Kiểm soát' }, { label: 'Phê duyệt lệnh' }]}>
      <ApprovalsPage />
    </AppLayout>
  );
}
