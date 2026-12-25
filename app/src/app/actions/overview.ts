'use server';

import { getOpsOverview } from '@/lib/bank/overview.service';

export async function getOpsOverviewAction(chain: unknown) {
  return getOpsOverview(chain);
}
