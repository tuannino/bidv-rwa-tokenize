const USER_REJECTED_CODE = 4001;
const CHAIN_NOT_ADDED_CODE = 4902;

interface ErrorLike {
  name?: unknown;
  code?: unknown;
  cause?: unknown;
  shortMessage?: unknown;
  message?: unknown;
}

function chainOf(error: unknown): ErrorLike[] {
  const chain: ErrorLike[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 10 && current !== null && typeof current === 'object'; depth += 1) {
    chain.push(current as ErrorLike);
    current = (current as ErrorLike).cause;
  }
  return chain;
}

export function isUserRejection(error: unknown): boolean {
  return chainOf(error).some(
    (level) => level.name === 'UserRejectedRequestError' || level.code === USER_REJECTED_CODE,
  );
}

export function describeSwitchError(error: unknown, targetLabel: string): string {
  if (isUserRejection(error)) {
    return `Bạn đã từ chối chuyển mạng. Vẫn cần chuyển ví sang ${targetLabel} mới thực hiện được giao dịch.`;
  }

  const levels = chainOf(error);

  if (levels.some((level) => level.code === CHAIN_NOT_ADDED_CODE)) {
    return `Ví chưa có mạng ${targetLabel} và cũng chưa thêm được. Hãy thêm mạng này trong phần cài đặt của ví rồi thử lại.`;
  }

  if (levels.some((level) => level.name === 'ProviderNotFoundError')) {
    return 'Không tìm thấy ví trong trình duyệt. Hãy cài ví rồi tải lại trang.';
  }

  if (levels.some((level) => level.name === 'SwitchChainNotSupportedError')) {
    return `Ví đang dùng không cho phép ứng dụng đổi mạng. Hãy tự chuyển sang ${targetLabel} trong ví.`;
  }

  const shortMessage = levels
    .map((level) => level.shortMessage)
    .filter((text): text is string => typeof text === 'string' && text.length > 0)
    .at(-1);

  return shortMessage
    ? `Không chuyển được sang ${targetLabel}: ${shortMessage}`
    : `Không chuyển được sang ${targetLabel}. Hãy tự chuyển mạng trong ví rồi tải lại trang.`;
}
