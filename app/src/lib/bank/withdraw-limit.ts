export interface WithdrawQuote {
  receivedVnd: string | null;
  exceedsLimit: boolean;
}

export function quoteWithdraw(amountVnd: string, withdrawableVnd: string): WithdrawQuote {
  if (!/^\d+$/.test(amountVnd) || BigInt(amountVnd) === 0n) return { receivedVnd: null, exceedsLimit: false };
  const amount = BigInt(amountVnd);
  return { receivedVnd: amount.toString(), exceedsLimit: amount > BigInt(withdrawableVnd) };
}
