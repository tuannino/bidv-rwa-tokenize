import type { DistributionPeriodView } from '@/lib/bank/distribution.service';

export function approvedAmountLabel(
  period: Pick<DistributionPeriodView, 'approvalStatus' | 'expectedAmount' | 'approvedAmount'>,
  variant: 'cell' | 'table',
): string {
  const unit = variant === 'cell' ? ' VNDB' : '';
  if (period.approvedAmount) return `${vnd(period.approvedAmount)}${unit}`;
  if (period.approvalStatus === null && period.expectedAmount) {
    return `Đang so số: ${vnd(period.expectedAmount)} VNDB`;
  }
  if (period.approvalStatus === 'AMOUNT_CHANGED') {
    const typed = period.expectedAmount ? `${vnd(period.expectedAmount)} VNDB ` : '';
    return `Chưa có (lần duyệt ${typed}lệch số trên chuỗi)`;
  }
  return variant === 'cell' ? 'chưa có' : 'không có';
}

const vnd = (value: string) => BigInt(value).toLocaleString('vi-VN');
