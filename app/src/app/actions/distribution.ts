'use server';

import {
  approveDistribution,
  continueDistribution,
  getDistributionOverview,
  getDistributionPage,
  listDistributionPayouts,
  listDistributionPeriods,
  reapproveDistribution,
} from '@/lib/bank/distribution-approval.service';
import { listDistributionRuns } from '@/lib/bank/distribution-trigger.service';
import { getDistributionPeriod } from '@/lib/bank/distribution.service';

export async function getDistributionOverviewAction(input: unknown) {
  return getDistributionOverview(input);
}

export async function getDistributionPageAction(input: unknown) {
  return getDistributionPage(input);
}

export async function approveDistributionAction(input: unknown) {
  return approveDistribution(input);
}

export async function reapproveDistributionAction(input: unknown) {
  return reapproveDistribution(input);
}

export async function continueDistributionAction(input: unknown) {
  return continueDistribution(input);
}

export async function listDistributionPeriodsAction(input: unknown) {
  return listDistributionPeriods(input);
}

export async function listDistributionPayoutsAction(input: unknown) {
  return listDistributionPayouts(input);
}

export async function listDistributionRunsAction(input: unknown) {
  return listDistributionRuns(input);
}

export async function getDistributionPeriodAction(input: unknown) {
  return getDistributionPeriod(input);
}
