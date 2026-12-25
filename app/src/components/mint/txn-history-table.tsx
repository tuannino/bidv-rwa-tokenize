import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { TxnView } from '@/lib/bank/mint.service';
import { operationLabel } from '@/lib/txn-labels';

type BadgeVariant = NonNullable<React.ComponentProps<typeof Badge>['variant']>;

const TXN_STATUS_TONES: Record<TxnView['status'], BadgeVariant> = { CONFIRMED: 'ok', FAILED: 'bad', PENDING: 'warn' };

export function TxnHistoryTable({ txns }: { txns: TxnView[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Thời điểm</TableHead>
          <TableHead>Nghiệp vụ</TableHead>
          <TableHead>Ví nhận</TableHead>
          <TableHead className="text-right">Số lượng</TableHead>
          <TableHead>Trạng thái</TableHead>
          <TableHead>Vai trò</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {txns.map((txn) => (
          <TableRow key={txn.id}>
            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
              {new Date(txn.createdAt).toLocaleTimeString('vi-VN')}
            </TableCell>
            <TableCell className="font-medium">{operationLabel(txn.operation)}</TableCell>
            <TableCell className="font-code text-xs">
              {txn.toWallet ? `${txn.toWallet.slice(0, 10)}…${txn.toWallet.slice(-4)}` : '–'}
            </TableCell>
            <TableCell className="text-right tabular-nums">{txn.amount ?? '–'}</TableCell>
            <TableCell>
              <Badge variant={TXN_STATUS_TONES[txn.status]}>{txn.status}</Badge>
            </TableCell>
            <TableCell className="text-xs text-muted-foreground">{txn.actorRole}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
