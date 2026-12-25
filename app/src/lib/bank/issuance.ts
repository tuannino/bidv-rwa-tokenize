import { WPT_ISSUE_PRICE_VND } from '@/lib/config/issue-terms';

export { WPT_ISSUE_PRICE_VND };

export function wptToVnd(amount: string, issuePriceVnd: string | number | bigint): string {
  return (BigInt(amount) * BigInt(issuePriceVnd)).toString();
}
