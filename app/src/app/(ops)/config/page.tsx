import { AppLayout } from '@/components/layout/app-layout';
import { PriceConfigPage } from '@/components/pages/price-config';
import { assertCan } from '@/lib/rbac';
import { currentRole } from '@/lib/rbac/session';

export default async function PriceConfigRoute() {
  assertCan(await currentRole(), 'ops:read');
  return (
    <AppLayout breadcrumbs={[{ label: 'Vận hành' }, { label: 'Giá và phát hành' }]}>
      <PriceConfigPage />
    </AppLayout>
  );
}
