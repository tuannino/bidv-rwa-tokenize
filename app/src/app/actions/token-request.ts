'use server';

import {
  approveTokenRequest,
  createTokenRequest,
  getApprovalStats,
  getDraftStats,
  getPendingWork,
  getTokenInfo,
  getTokenRequestDetail,
  listTokenRequests,
  previewTokenRequest,
  reconcileTokenRequest,
  rejectTokenRequest,
} from '@/lib/bank/token-request.service';

export async function previewTokenRequestAction(input: unknown) {
  return previewTokenRequest(input);
}

export async function createTokenRequestAction(input: unknown) {
  return createTokenRequest(input);
}

export async function approveTokenRequestAction(input: unknown) {
  return approveTokenRequest(input);
}

export async function reconcileTokenRequestAction(input: unknown) {
  return reconcileTokenRequest(input);
}

export async function rejectTokenRequestAction(input: unknown) {
  return rejectTokenRequest(input);
}

export async function listTokenRequestsAction(input: unknown) {
  return listTokenRequests(input);
}

export async function getTokenInfoAction(input: unknown) {
  return getTokenInfo(input);
}

export async function getDraftStatsAction(chain: unknown) {
  return getDraftStats(chain);
}

export async function getApprovalStatsAction(chain: unknown) {
  return getApprovalStats(chain);
}

export async function getPendingWorkAction(chain: unknown) {
  return getPendingWork(chain);
}

export async function getTokenRequestDetailAction(input: unknown) {
  return getTokenRequestDetail(input);
}
