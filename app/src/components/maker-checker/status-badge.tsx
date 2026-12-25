import { Badge } from '@/components/ui/badge';
import type { TokenRequestStatus } from '@/lib/store/token-request.store.port';
import { STATUS_LABELS } from './gates';

const VARIANTS: Record<TokenRequestStatus, 'ok' | 'warn' | 'bad' | 'info'> = {
  PENDING: 'warn',
  EXECUTING: 'info',
  COMPLETED: 'ok',
  REJECTED: 'bad',
  FAILED: 'bad',
};

export function StatusBadge({ status }: { status: TokenRequestStatus }) {
  return (
    <Badge variant={VARIANTS[status]} data-status={status}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}
