import type { PaymentWithdrawStatus } from '@/lib/store/payment-withdraw.store.port';

export const PAYMENT_WITHDRAW_STATUS_LABELS: Record<PaymentWithdrawStatus, string> = {
  CREATED: 'Chờ gửi',
  SENDING: 'Chờ ký trong ví',
  SUBMITTED: 'Đã gửi, chờ xác nhận',
  COMPLETED: 'Hoàn tất',
  FAILED: 'Thất bại',
  CANCELLED: 'Đã huỷ',
  EXPIRED: 'Hết hạn',
};

export const PAYMENT_WITHDRAW_STATUS_TONES: Record<PaymentWithdrawStatus, 'ok' | 'warn' | 'bad' | 'info'> = {
  CREATED: 'warn',
  SENDING: 'warn',
  SUBMITTED: 'warn',
  COMPLETED: 'ok',
  FAILED: 'bad',
  CANCELLED: 'info',
  EXPIRED: 'info',
};
