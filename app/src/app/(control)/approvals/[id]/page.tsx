import { AppLayout } from '@/components/layout/app-layout';
import { ApprovalDetailPage } from '@/components/pages/approval-detail';

export default async function ApprovalDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AppLayout
      breadcrumbs={[
        { label: 'Kiểm soát' },
        { label: 'Phê duyệt lệnh', href: '/approvals' },
        { label: id.slice(0, 8) },
      ]}
    >
      <ApprovalDetailPage requestId={id} />
    </AppLayout>
  );
}
