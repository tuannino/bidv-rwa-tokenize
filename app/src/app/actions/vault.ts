'use server';

import { getVaultConfigHistory, getVaultOverview, saveVaultConfig } from '@/lib/bank/vault.service';

export async function getVaultOverviewAction(input: unknown) {
  return getVaultOverview(input);
}

export async function saveVaultConfigAction(input: unknown) {
  return saveVaultConfig(input);
}

export async function getVaultConfigHistoryAction(input: unknown) {
  return getVaultConfigHistory(input);
}
