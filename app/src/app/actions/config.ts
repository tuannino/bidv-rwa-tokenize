'use server';

import { getIssuePrice, getPriceConfigOverview, setIssuePrice } from '@/lib/bank/config.service';
import { chainSchema } from '@/lib/bank/schemas';

export async function setIssuePriceAction(input: unknown) {
  return setIssuePrice(input);
}

export async function getIssuePriceAction(chain: unknown) {
  const parsed = chainSchema.safeParse(chain);
  if (!parsed.success) throw new Error('Chain không hợp lệ.');
  return getIssuePrice(parsed.data);
}

export async function getPriceConfigOverviewAction(input: unknown) {
  return getPriceConfigOverview(input);
}
