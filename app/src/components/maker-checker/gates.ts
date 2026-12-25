import type { RequestCheck, TokenRequestDetailView } from '@/lib/bank/token-request.service';
import type { TokenRequestStatus } from '@/lib/store/token-request.store.port';
import { formatAmount } from '@/lib/format';

export const STATUS_LABELS: Record<TokenRequestStatus, string> = {
  PENDING: 'Chờ duyệt',
  EXECUTING: 'Đang xử lý',
  COMPLETED: 'Hoàn tất',
  REJECTED: 'Từ chối',
  FAILED: 'Thất bại',
};

export type PreviewState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'checked'; checks: RequestCheck[]; allPassed: boolean }
  | { kind: 'invalid'; message: string; fieldErrors?: Record<string, string[]> };

const FIELD_LABELS: Record<string, string> = {
  chain: 'Chuỗi',
  tokenSymbol: 'Token',
  amount: 'Số lượng',
  wallet: 'Ví đích',
  burnSource: 'Nguồn',
  reason: 'Lý do',
  documentRef: 'Chứng từ',
  effectiveDate: 'Ngày hiệu lực',
  note: 'Ghi chú',
};

export function describeInvalid(
  message: string,
  fieldErrors: Record<string, string[] | undefined> | undefined,
): string {
  const details = Object.entries(fieldErrors ?? {})
    .flatMap(([field, errors]) =>
      (errors ?? []).map((error) => `${FIELD_LABELS[field] ?? field}: ${error}`),
    )
    .join('; ');
  return details ? `${message} ${details}` : message;
}

export function submitBlockReason(preview: PreviewState, needsConfirmation = false): string | null {
  switch (preview.kind) {
    case 'idle':
      return 'Nhập ký hiệu token và nội dung yêu cầu để hệ thống kiểm tra điều kiện.';
    case 'loading':
      return 'Đang kiểm tra điều kiện…';
    case 'invalid':
      return preview.message;
    case 'checked': {
      const failed = preview.checks.filter((check) => !check.passed);
      if (failed.length > 0 || !preview.allPassed) {
        return `Điều kiện chưa đạt: ${failed.map((check) => `${check.label} (${check.detail})`).join('; ')}`;
      }
      if (needsConfirmation) {
        return 'Huỷ theo toàn bộ nguồn cung phải xác nhận lại trước khi gửi.';
      }
      return null;
    }
  }
}

export type BurnSource = 'UNDISTRIBUTED' | 'TOTAL_SUPPLY';

export const BURN_SOURCE_LABELS: Record<BurnSource, string> = {
  UNDISTRIBUTED: 'Phần chưa phân phối',
  TOTAL_SUPPLY: 'Toàn bộ nguồn cung',
};

export function burnSourceEffect(
  source: BurnSource,
  totalSupply: string | null,
): { amount: string | null; needsConfirmation: boolean; warning: string | null } {
  if (source === 'TOTAL_SUPPLY') {
    return {
      amount: totalSupply,
      needsConfirmation: true,
      warning:
        (totalSupply === null
          ? 'Bạn đang yêu cầu huỷ TOÀN BỘ nguồn cung. '
          : `Bạn đang yêu cầu huỷ TOÀN BỘ nguồn cung (${formatAmount(totalSupply)} token). `) +
        'Chỉ thực hiện được khi không còn token nào đang lưu hành. Đánh dấu ô xác nhận để tiếp tục.',
    };
  }
  return { amount: null, needsConfirmation: false, warning: null };
}

export function rejectBlockReason(reason: string): string | null {
  return reason.trim() === '' ? 'Phải nhập lý do từ chối.' : null;
}

export function decisionBlockReason(
  detail: Pick<TokenRequestDetailView, 'request' | 'selfApprovalReason'>,
): string | null {
  if (detail.request.status !== 'PENDING') {
    return `Yêu cầu đang ở trạng thái "${STATUS_LABELS[detail.request.status]}", không còn chờ duyệt.`;
  }
  return detail.selfApprovalReason;
}

export function approveBlockReason(
  detail: Pick<TokenRequestDetailView, 'request' | 'selfApprovalReason' | 'approveWarning'>,
): string | null {
  return decisionBlockReason(detail) ?? detail.approveWarning?.message ?? null;
}

export function burnAmountShown(
  type: 'MINT' | 'BURN',
  source: BurnSource,
  typedAmount: string,
  totalSupply: string | null,
): string {
  return type === 'BURN' && source === 'TOTAL_SUPPLY' ? (totalSupply ?? '') : typedAmount;
}

export function approveWarningFigures(warning: NonNullable<TokenRequestDetailView['approveWarning']>): string | null {
  if (warning.requested === null || warning.available === null) return null;
  const available = {
    MINT_REMAINING: 'còn được phép phát hành',
    BURN_FULL_SUPPLY: 'tổng cung hiện tại',
    BURN_UNDISTRIBUTED: 'phần chưa phân phối còn',
    TOKEN_UNREADABLE: null,
  }[warning.kind];
  if (available === null) return null;
  return `Số lượng yêu cầu ${formatAmount(warning.requested)}; ${available} ${formatAmount(warning.available)}.`;
}
