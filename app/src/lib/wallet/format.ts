export function shortenAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function formatNativeAmount(
  value: bigint,
  decimals: number,
  maxFractionDigits = 4,
): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;

  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const fractionRaw = (abs % base).toString().padStart(decimals, '0');

  const fraction = fractionRaw.slice(0, maxFractionDigits).replace(/0+$/, '');
  const wholeText = whole.toLocaleString('vi-VN');

  return `${negative ? '-' : ''}${wholeText}${fraction ? `,${fraction}` : ''}`;
}
