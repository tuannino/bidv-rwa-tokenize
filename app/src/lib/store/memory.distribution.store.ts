import 'server-only';

import { randomUUID } from 'node:crypto';
import type { ChainKey } from '@bidv/shared';
import {
  assertDistributionApprovalStatus,
  assertDistributionPayoutStatus,
  assertDistributionPeriodStatus,
  assertVaultCloseStatus,
  isActivePeriodStatus,
  type DistributionPeriodStatus,
  type DistributionPayoutRecord,
  type DistributionPeriodRecord,
  type IDistributionStore,
  type NewDistributionPeriod,
} from './distribution.store.port';
import { memoryState } from './memory.state';
import {
  assertAmount,
  assertBulkSize,
  assertNoDuplicateWallet,
  assertSnapshotId,
  ForeignKeyError,
  UniqueConstraintError,
} from './store.errors';

interface DistributionState {
  periods: DistributionPeriodRecord[];
  payouts: DistributionPayoutRecord[];
}

const state = (): DistributionState =>
  memoryState('distribution', () => ({ periods: [], payouts: [] }));

const sameWallet = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const newestPeriodFirst = (a: DistributionPeriodRecord, b: DistributionPeriodRecord) =>
  b.openedAt.localeCompare(a.openedAt) || b.id.localeCompare(a.id);

const newestPayoutFirst = (a: DistributionPayoutRecord, b: DistributionPayoutRecord) =>
  b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

const NO_CHAIN_LINK = {
  distributorAddress: null,
  distributionId: null,
  openTxHash: null,
  vaultPeriodRef: null,
  vaultCloseStatus: null,
  vaultCloseTxHash: null,
  approvalStatus: null,
  expectedAmount: null,
  approvedAmount: null,
  approvedBy: null,
  approvedAt: null,
  reapprovedFrom: null,
} as const;

const activeChainFor = (status: DistributionPeriodStatus, chain: ChainKey): ChainKey | null =>
  isActivePeriodStatus(status) ? chain : null;

function assertActiveChainFree(activeChain: ChainKey | null, exceptId: string | null): void {
  if (activeChain === null) return;
  if (state().periods.some((other) => other.id !== exceptId && other.activeChain === activeChain)) {
    throw new UniqueConstraintError(
      'DistributionPeriod',
      ['activeChain'],
      `Chain "${activeChain}" đã có một kỳ chia đang hoạt động.`,
    );
  }
}

const openedBefore = (a: DistributionPeriodRecord, b: DistributionPeriodRecord) =>
  a.openedAt < b.openedAt || (a.openedAt === b.openedAt && a.id < b.id);

function insertPeriod(record: DistributionPeriodRecord): DistributionPeriodRecord {
  if (state().periods.some((existing) => existing.periodKey === record.periodKey)) {
    throw new UniqueConstraintError(
      'DistributionPeriod',
      ['periodKey'],
      `Kỳ "${record.periodKey}" đã được mở.`,
    );
  }
  assertActiveChainFree(record.activeChain, null);
  state().periods.push(record);
  return { ...record };
}

export function createMemoryDistributionStore(): IDistributionStore {
  return {
    kind: 'memory',

    async openPeriod(period: NewDistributionPeriod): Promise<DistributionPeriodRecord> {
      const status = assertDistributionPeriodStatus(period.status ?? 'OPEN');
      const record: DistributionPeriodRecord = {
        id: randomUUID(),
        periodKey: period.periodKey,
        snapshotId: assertSnapshotId(period.snapshotId),
        totalAmount: assertAmount('totalAmount', period.totalAmount),
        totalSupplyAt: assertAmount('totalSupplyAt', period.totalSupplyAt),
        status,
        chain: period.chain,
        openedAt: new Date().toISOString(),
        completedAt: null,
        ...NO_CHAIN_LINK,
        activeChain: activeChainFor(status, period.chain),
      };
      return insertPeriod(record);
    },

    async reservePeriod({ periodKey, chain, approval }) {
      const now = new Date().toISOString();
      return insertPeriod({
        id: randomUUID(),
        periodKey,
        snapshotId: 0,
        totalAmount: '0',
        totalSupplyAt: '0',
        status: 'OPENING',
        chain,
        openedAt: now,
        completedAt: null,
        ...NO_CHAIN_LINK,
        expectedAmount: approval ? assertAmount('expectedAmount', approval.expectedAmount) : null,
        approvedBy: approval?.approvedBy ?? null,
        approvedAt: approval ? now : null,
        activeChain: chain,
      });
    },

    async setOpenTxHash({ id, openTxHash }) {
      const found = state().periods.find((period) => period.id === id && period.status === 'OPENING');
      if (!found) return null;
      found.openTxHash = openTxHash;
      return { ...found };
    },

    async completeOpening(input) {
      const snapshotId = assertSnapshotId(input.snapshotId);
      const totalAmount = assertAmount('totalAmount', input.totalAmount);
      const totalSupplyAt = assertAmount('totalSupplyAt', input.totalSupplyAt);
      const found = state().periods.find(
        (period) => period.id === input.id && period.status === 'OPENING',
      );
      if (!found) return null;
      Object.assign(found, {
        status: 'OPEN',
        distributionId: input.distributionId,
        distributorAddress: input.distributorAddress,
        snapshotId,
        totalAmount,
        totalSupplyAt,
      });
      return { ...found };
    },

    async deleteOpeningPeriod(id) {
      const periods = state().periods;
      const at = periods.findIndex((period) => period.id === id && period.status === 'OPENING');
      if (at < 0) return false;
      periods.splice(at, 1);
      return true;
    },

    async reserveVaultClose({ id, vaultPeriodRef }) {
      const found = state().periods.find((period) => period.id === id);
      if (!found || found.vaultCloseStatus !== null || found.distributionId === null) return null;
      const earlierNotDone = state().periods.some(
        (other) =>
          other.id !== found.id &&
          other.chain === found.chain &&
          other.distributionId !== null &&
          openedBefore(other, found) &&
          other.vaultCloseStatus !== 'DONE',
      );
      if (earlierNotDone) return null;
      found.vaultPeriodRef = vaultPeriodRef;
      found.vaultCloseStatus = 'PENDING';
      return { ...found };
    },

    async transitionVaultClose({ id, from, to, expectedTxHash, txHash }) {
      const next = assertVaultCloseStatus(to);
      const found = state().periods.find((period) => period.id === id);
      if (!found || found.vaultCloseStatus !== from) return null;
      if (expectedTxHash !== undefined && found.vaultCloseTxHash !== expectedTxHash) return null;
      found.vaultCloseStatus = next;
      if (txHash !== undefined) found.vaultCloseTxHash = txHash;
      return { ...found };
    },

    async findPeriod(id) {
      const found = state().periods.find((period) => period.id === id);
      return found ? { ...found } : null;
    },

    async findPeriodByKey(periodKey) {
      const found = state().periods.find((period) => period.periodKey === periodKey);
      return found ? { ...found } : null;
    },

    async listPeriods(options = {}) {
      const { chain, status, limit = 50, offset = 0 } = options;
      return state()
        .periods.filter((period) => (chain ? period.chain === chain : true))
        .filter((period) => (status ? period.status === status : true))
        .sort(newestPeriodFirst)
        .slice(offset, offset + limit)
        .map((period) => ({ ...period }));
    },

    async countPeriods(options = {}) {
      const { chain } = options;
      return state().periods.filter((period) => (chain ? period.chain === chain : true)).length;
    },

    async findActivePeriod(chain) {
      const found = state().periods.find((period) => period.activeChain === chain);
      return found ? { ...found } : null;
    },

    async setApproval(input) {
      const next = assertDistributionApprovalStatus(input.approvalStatus);
      const approvedAmount =
        input.approvedAmount == null ? input.approvedAmount : assertAmount('approvedAmount', input.approvedAmount);
      const reapprovedFrom =
        input.reapprovedFrom == null ? input.reapprovedFrom : assertAmount('reapprovedFrom', input.reapprovedFrom);
      const found = state().periods.find(
        (period) => period.id === input.id && period.activeChain !== null && period.approvalStatus === input.from,
      );
      if (!found) return null;
      found.approvalStatus = next;
      if (approvedAmount !== undefined) found.approvedAmount = approvedAmount;
      if (input.approvedBy !== undefined) found.approvedBy = input.approvedBy;
      if (input.approvedAt !== undefined) found.approvedAt = input.approvedAt;
      if (reapprovedFrom !== undefined) found.reapprovedFrom = reapprovedFrom;
      return { ...found };
    },

    async setPeriodStatus({ id, status, completedAt }) {
      const next = assertDistributionPeriodStatus(status);
      const found = state().periods.find((period) => period.id === id);
      if (!found) return null;

      const activeChain = activeChainFor(next, found.chain);
      assertActiveChainFree(activeChain, found.id);
      found.status = next;
      found.activeChain = activeChain;
      if (completedAt !== undefined) found.completedAt = completedAt;
      return { ...found };
    },

    async createPayouts({ periodId, rows }) {
      assertBulkSize('rows', rows.length);
      assertNoDuplicateWallet(
        'DistributionPayout',
        'investorWallet',
        rows.map((row) => row.investorWallet),
      );

      const now = new Date().toISOString();
      const records: DistributionPayoutRecord[] = rows.map((row) => ({
        id: randomUUID(),
        periodId,
        investorWallet: row.investorWallet,
        balanceAt: assertAmount('balanceAt', row.balanceAt),
        amount: assertAmount('amount', row.amount),
        status: assertDistributionPayoutStatus(row.status ?? 'PENDING'),
        txHash: null,
        batchNo: row.batchNo ?? null,
        createdAt: now,
        updatedAt: now,
      }));

      if (!state().periods.some((period) => period.id === periodId)) {
        throw new ForeignKeyError(
          'DistributionPayout',
          'periodId',
          `Không có kỳ chia nào mang mã "${periodId}".`,
        );
      }

      for (const record of records) {
        const clash = state().payouts.find(
          (payout) =>
            payout.periodId === record.periodId &&
            payout.investorWallet === record.investorWallet,
        );
        if (clash) {
          throw new UniqueConstraintError(
            'DistributionPayout',
            ['periodId', 'investorWallet'],
            `Ví "${record.investorWallet}" đã có hồ sơ chia trong kỳ này.`,
          );
        }
      }

      state().payouts.push(...records);
      return records.map((record) => ({ ...record }));
    },

    async markPayout({ periodId, investorWallet, status, txHash, batchNo }) {
      const next = assertDistributionPayoutStatus(status);
      const found = state().payouts.find(
        (payout) => payout.periodId === periodId && payout.investorWallet === investorWallet,
      );
      if (!found) return null;

      found.status = next;
      if (txHash !== undefined) found.txHash = txHash;
      if (batchNo !== undefined) found.batchNo = batchNo;
      found.updatedAt = new Date().toISOString();
      return { ...found };
    },

    async countPayouts({ periodId }) {
      return state().payouts.filter((payout) => payout.periodId === periodId).length;
    },

    async listPayouts(options = {}) {
      const { periodId, investorWallet, status, limit = 50, offset = 0 } = options;
      return state()
        .payouts.filter((payout) => (periodId ? payout.periodId === periodId : true))
        .filter((payout) =>
          investorWallet ? sameWallet(payout.investorWallet, investorWallet) : true,
        )
        .filter((payout) => (status ? payout.status === status : true))
        .sort(newestPayoutFirst)
        .slice(offset, offset + limit)
        .map((payout) => ({ ...payout }));
    },
  };
}
