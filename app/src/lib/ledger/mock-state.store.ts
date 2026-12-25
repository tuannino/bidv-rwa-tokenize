import 'server-only';

import { MOCK_VAULT_ADDRESS } from '@bidv/shared';
import { WPT_ISSUE_PRICE_VND } from '@/lib/config/issue-terms';
import { addressKey } from './address';
import type { VaultConfigParam, VaultLockMode } from './ledger.port';

export interface MockSnapshotRecord {
  balances: Map<string, bigint>;
  totalSupply: bigint;
}

export const MOCK_CLAIM_WINDOW_MS = 180 * 24 * 60 * 60 * 1000;

export interface MockDistributionRecord {
  snapshotId: number;
  period: string;
  amount: bigint;
  claimed: bigint;
  totalSupplyAt: bigint;
  claimDeadline: number;
  closed: boolean;
  paid: Set<string>;
}

export interface MockDistributionLedger {
  distributions: Map<number, MockDistributionRecord>;
  byPeriod: Map<string, number>;
  nextDistributionId: number;
  totalReserved: bigint;
}

export interface MockVaultWithdrawal {
  to: string;
  amount: bigint;
  operator: string;
  txHash: string;
  blockNumber: number;
}

export interface MockVaultPeriodClose {
  periodRef: bigint;
  distributedPrev: bigint;
  rateBps: bigint;
  percentLocked: bigint;
  operator: string;
  txHash: string;
  blockNumber: number;
  timestamp: number;
}

export interface MockVaultConfigEvent {
  param: VaultConfigParam;
  value: string;
  txHash: string;
  blockNumber: number;
  timestamp: number;
}

export interface MockPaymentTransfer {
  tag: string;
  txHash: string;
  from: string;
  to: string;
  value: bigint;
  blockNumber: number;
}

export interface MockVaultState {
  lockMode: VaultLockMode;
  fixedLockAmount: bigint;
  percentRateBps: bigint;
  pendingPercentRateBps: bigint;
  hasPendingRate: boolean;
  netProceeds: bigint;
  lastPeriodRef: bigint;
  lastDistributedPrev: bigint;
  percentLocked: bigint;
  payoutWallet?: string;
  paused: boolean;
  withdrawals: MockVaultWithdrawal[];
  periodCloses: MockVaultPeriodClose[];
  configEvents: MockVaultConfigEvent[];
}

export interface MockLedgerState {
  balances: Map<string, bigint>;
  whitelisted: Set<string>;
  frozen: Set<string>;
  totalSupply: bigint;
  nonce: number;
  initialSupplyMinted: boolean;
  spvWallet?: string;
  wptPriceVnd: bigint;
  priceHydrated: boolean;
  paymentBalances: Map<string, bigint>;
  paymentAllowances: Map<string, bigint>;
  settledOrders: Map<string, string>;
  snapshots: Map<number, MockSnapshotRecord>;
  lastSnapshotId: number;
  distributionLedger: MockDistributionLedger;
  profitPool: bigint;
  settlementMode: boolean;
  navRate: bigint;
  vault: MockVaultState;
  paymentTransfers: MockPaymentTransfer[];
}

export interface MockLedgerStateStore {
  readonly kind: 'memory' | 'postgres';
  read<T>(fn: (state: Readonly<MockLedgerState>) => T): Promise<T>;
  mutate<T>(fn: (state: MockLedgerState) => T): Promise<T>;
  resetForTest?(): void | Promise<void>;
}

const DEFAULT_WPT_PRICE_VND = BigInt(WPT_ISSUE_PRICE_VND);

const emptyDistributionLedger = (): MockDistributionLedger => ({
  distributions: new Map(),
  byPeriod: new Map(),
  nextDistributionId: 0,
  totalReserved: 0n,
});

export function createDefaultMockVaultState(): MockVaultState {
  return {
    lockMode: 'UNSET',
    fixedLockAmount: 0n,
    percentRateBps: 0n,
    pendingPercentRateBps: 0n,
    hasPendingRate: false,
    netProceeds: 0n,
    lastPeriodRef: 0n,
    lastDistributedPrev: 0n,
    percentLocked: 0n,
    payoutWallet: undefined,
    paused: false,
    withdrawals: [],
    periodCloses: [],
    configEvents: [],
  };
}

const MOCK_VAULT_KEY = addressKey(MOCK_VAULT_ADDRESS);

export function createDefaultMockLedgerState(): MockLedgerState {
  return {
    balances: new Map(),
    whitelisted: new Set([MOCK_VAULT_KEY]),
    frozen: new Set(),
    totalSupply: 0n,
    nonce: 0,
    initialSupplyMinted: false,
    spvWallet: undefined,
    wptPriceVnd: DEFAULT_WPT_PRICE_VND,
    priceHydrated: false,
    paymentBalances: new Map(),
    paymentAllowances: new Map(),
    settledOrders: new Map(),
    snapshots: new Map(),
    lastSnapshotId: 0,
    distributionLedger: emptyDistributionLedger(),
    profitPool: 0n,
    settlementMode: false,
    navRate: DEFAULT_WPT_PRICE_VND,
    vault: createDefaultMockVaultState(),
    paymentTransfers: [],
  };
}

export function cloneMockLedgerState(source: Readonly<MockLedgerState>): MockLedgerState {
  return {
    balances: new Map(source.balances),
    whitelisted: new Set(source.whitelisted),
    frozen: new Set(source.frozen),
    totalSupply: source.totalSupply,
    nonce: source.nonce,
    initialSupplyMinted: source.initialSupplyMinted,
    spvWallet: source.spvWallet,
    wptPriceVnd: source.wptPriceVnd,
    priceHydrated: source.priceHydrated,
    paymentBalances: new Map(source.paymentBalances),
    paymentAllowances: new Map(source.paymentAllowances),
    settledOrders: new Map(source.settledOrders),
    snapshots: new Map(
      [...source.snapshots].map(([id, snapshot]) => [
        id,
        { balances: new Map(snapshot.balances), totalSupply: snapshot.totalSupply },
      ]),
    ),
    lastSnapshotId: source.lastSnapshotId,
    distributionLedger: {
      distributions: new Map(
        [...source.distributionLedger.distributions].map(([id, record]) => [
          id,
          { ...record, paid: new Set(record.paid) },
        ]),
      ),
      byPeriod: new Map(source.distributionLedger.byPeriod),
      nextDistributionId: source.distributionLedger.nextDistributionId,
      totalReserved: source.distributionLedger.totalReserved,
    },
    profitPool: source.profitPool,
    settlementMode: source.settlementMode,
    navRate: source.navRate,
    vault: {
      ...source.vault,
      withdrawals: source.vault.withdrawals.map((event) => ({ ...event })),
      periodCloses: source.vault.periodCloses.map((event) => ({ ...event })),
      configEvents: source.vault.configEvents.map((event) => ({ ...event })),
    },
    paymentTransfers: source.paymentTransfers.map((transfer) => ({ ...transfer })),
  };
}

type EncodedSnapshot = {
  balances: Record<string, string>;
  totalSupply: string;
};

type EncodedDistribution = {
  snapshotId: number;
  period: string;
  amount: string;
  claimed: string;
  totalSupplyAt: string;
  claimDeadline: number;
  closed: boolean;
  paid: string[];
};

type EncodedDistributionLedger = {
  distributions: Record<string, EncodedDistribution>;
  byPeriod: Record<string, number>;
  nextDistributionId: number;
  totalReserved: string;
};

type EncodedVaultWithdrawal = {
  to: string;
  amount: string;
  operator: string;
  txHash: string;
  blockNumber: number;
};

type EncodedVaultPeriodClose = {
  periodRef: string;
  distributedPrev: string;
  rateBps: string;
  percentLocked: string;
  operator: string;
  txHash: string;
  blockNumber: number;
  timestamp: number;
};

type EncodedVaultState = {
  lockMode: VaultLockMode;
  fixedLockAmount: string;
  percentRateBps: string;
  pendingPercentRateBps: string;
  hasPendingRate: boolean;
  netProceeds: string;
  lastPeriodRef: string;
  lastDistributedPrev: string;
  percentLocked: string;
  payoutWallet?: string;
  paused: boolean;
  withdrawals: EncodedVaultWithdrawal[];
  periodCloses: EncodedVaultPeriodClose[];
  configEvents?: MockVaultConfigEvent[];
};

export type EncodedMockLedgerState = {
  balances: Record<string, string>;
  whitelisted: string[];
  frozen: string[];
  totalSupply: string;
  nonce: number;
  initialSupplyMinted: boolean;
  spvWallet?: string;
  wptPriceVnd: string;
  priceHydrated: boolean;
  paymentBalances: Record<string, string>;
  paymentAllowances: Record<string, string>;
  settledOrders?: Record<string, string>;
  snapshots: Record<string, EncodedSnapshot>;
  lastSnapshotId: number;
  distributionLedger: EncodedDistributionLedger;
  profitPool: string;
  settlementMode: boolean;
  navRate: string;
  vault?: EncodedVaultState;
  paymentTransfers?: Array<Omit<MockPaymentTransfer, 'value'> & { value: string }>;
};

const sortedStrings = (values: Iterable<string>): string[] => [...values].sort();

function encodeBigintMap(values: ReadonlyMap<string, bigint>): Record<string, string> {
  return Object.fromEntries(
    [...values.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([key, value]) => [key, value.toString()]),
  );
}

function encodeDistributionLedger(ledger: MockDistributionLedger): EncodedDistributionLedger {
  return {
    distributions: Object.fromEntries(
      [...ledger.distributions.entries()]
        .sort(([left], [right]) => left - right)
        .map(([id, record]) => [
          id.toString(),
          {
            snapshotId: record.snapshotId,
            period: record.period,
            amount: record.amount.toString(),
            claimed: record.claimed.toString(),
            totalSupplyAt: record.totalSupplyAt.toString(),
            claimDeadline: record.claimDeadline,
            closed: record.closed,
            paid: sortedStrings(record.paid),
          },
        ]),
    ),
    byPeriod: Object.fromEntries(
      [...ledger.byPeriod.entries()].sort(([left], [right]) => left.localeCompare(right)),
    ),
    nextDistributionId: ledger.nextDistributionId,
    totalReserved: ledger.totalReserved.toString(),
  };
}

function encodeVault(vault: Readonly<MockVaultState>): EncodedVaultState {
  return {
    lockMode: vault.lockMode,
    fixedLockAmount: vault.fixedLockAmount.toString(),
    percentRateBps: vault.percentRateBps.toString(),
    pendingPercentRateBps: vault.pendingPercentRateBps.toString(),
    hasPendingRate: vault.hasPendingRate,
    netProceeds: vault.netProceeds.toString(),
    lastPeriodRef: vault.lastPeriodRef.toString(),
    lastDistributedPrev: vault.lastDistributedPrev.toString(),
    percentLocked: vault.percentLocked.toString(),
    ...(vault.payoutWallet ? { payoutWallet: vault.payoutWallet } : {}),
    paused: vault.paused,
    withdrawals: vault.withdrawals.map((event) => ({ ...event, amount: event.amount.toString() })),
    periodCloses: vault.periodCloses.map((event) => ({
      ...event,
      periodRef: event.periodRef.toString(),
      distributedPrev: event.distributedPrev.toString(),
      rateBps: event.rateBps.toString(),
      percentLocked: event.percentLocked.toString(),
    })),
    configEvents: vault.configEvents.map((event) => ({ ...event })),
  };
}

export function encodeMockLedgerState(state: Readonly<MockLedgerState>): EncodedMockLedgerState {
  return {
    balances: encodeBigintMap(state.balances),
    whitelisted: sortedStrings(state.whitelisted),
    frozen: sortedStrings(state.frozen),
    totalSupply: state.totalSupply.toString(),
    nonce: state.nonce,
    initialSupplyMinted: state.initialSupplyMinted,
    ...(state.spvWallet ? { spvWallet: state.spvWallet } : {}),
    wptPriceVnd: state.wptPriceVnd.toString(),
    priceHydrated: state.priceHydrated,
    paymentBalances: encodeBigintMap(state.paymentBalances),
    paymentAllowances: encodeBigintMap(state.paymentAllowances),
    settledOrders: Object.fromEntries([...state.settledOrders].sort(([left], [right]) => left.localeCompare(right))),
    snapshots: Object.fromEntries(
      [...state.snapshots.entries()]
        .sort(([left], [right]) => left - right)
        .map(([id, snapshot]) => [
          id.toString(),
          {
            balances: encodeBigintMap(snapshot.balances),
            totalSupply: snapshot.totalSupply.toString(),
          },
        ]),
    ),
    lastSnapshotId: state.lastSnapshotId,
    distributionLedger: encodeDistributionLedger(state.distributionLedger),
    profitPool: state.profitPool.toString(),
    settlementMode: state.settlementMode,
    navRate: state.navRate.toString(),
    vault: encodeVault(state.vault),
    paymentTransfers: state.paymentTransfers.map((transfer) => ({ ...transfer, value: transfer.value.toString() })),
  };
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`MockLedgerState.${label} phải là object.`);
  }
  return value as Record<string, unknown>;
}

function stringValue(value: unknown, label: string): string {
  if (typeof value !== 'string') throw new Error(`MockLedgerState.${label} phải là string.`);
  return value;
}

function bigintValue(value: unknown, label: string): bigint {
  const raw = stringValue(value, label);
  if (!/^-?\d+$/.test(raw)) throw new Error(`MockLedgerState.${label} không phải số nguyên.`);
  return BigInt(raw);
}

function integerValue(value: unknown, label: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new Error(`MockLedgerState.${label} phải là số nguyên không âm.`);
  }
  return value as number;
}

function booleanValue(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`MockLedgerState.${label} phải là boolean.`);
  return value;
}

function stringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`MockLedgerState.${label} phải là mảng string.`);
  }
  return value;
}

function decodeBigintMap(value: unknown, label: string): Map<string, bigint> {
  return new Map(
    Object.entries(record(value, label)).map(([key, item]) => [key, bigintValue(item, `${label}.${key}`)]),
  );
}

function decodeDistributionLedger(value: unknown): MockDistributionLedger {
  const root = record(value, 'distributionLedger');
  const distributions = new Map<number, MockDistributionRecord>();
  for (const [rawId, raw] of Object.entries(record(root.distributions, 'distributionLedger.distributions'))) {
    const id = Number(rawId);
    const label = `distributionLedger.distributions.${rawId}`;
    if (!Number.isSafeInteger(id) || id < 0) throw new Error(`MockLedgerState.${label} có mã sai.`);
    const item = record(raw, label);
    distributions.set(id, {
      snapshotId: integerValue(item.snapshotId, `${label}.snapshotId`),
      period: stringValue(item.period, `${label}.period`),
      amount: bigintValue(item.amount, `${label}.amount`),
      claimed: bigintValue(item.claimed, `${label}.claimed`),
      totalSupplyAt: bigintValue(item.totalSupplyAt, `${label}.totalSupplyAt`),
      claimDeadline: integerValue(item.claimDeadline, `${label}.claimDeadline`),
      closed: booleanValue(item.closed, `${label}.closed`),
      paid: new Set(stringArray(item.paid, `${label}.paid`)),
    });
  }
  return {
    distributions,
    byPeriod: new Map(
      Object.entries(record(root.byPeriod, 'distributionLedger.byPeriod')).map(([period, id]) => [
        period,
        integerValue(id, `distributionLedger.byPeriod.${period}`),
      ]),
    ),
    nextDistributionId: integerValue(root.nextDistributionId, 'distributionLedger.nextDistributionId'),
    totalReserved: bigintValue(root.totalReserved, 'distributionLedger.totalReserved'),
  };
}

function arrayValue(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`MockLedgerState.${label} phải là mảng.`);
  return value;
}

const LOCK_MODES: readonly VaultLockMode[] = ['UNSET', 'FIXED', 'PERCENT'];
const CONFIG_PARAMS: readonly VaultConfigParam[] = [
  'LOCK_MODE',
  'PERCENT_RATE',
  'PENDING_PERCENT_RATE',
  'FIXED_LOCK',
  'PAYOUT_WALLET',
];

function decodeVault(value: unknown): MockVaultState {
  const root = record(value, 'vault');
  const lockMode = root.lockMode;
  if (!LOCK_MODES.includes(lockMode as VaultLockMode)) {
    throw new Error('MockLedgerState.vault.lockMode phải là UNSET, FIXED hoặc PERCENT.');
  }
  const payoutWallet = root.payoutWallet;
  if (payoutWallet !== undefined && typeof payoutWallet !== 'string') {
    throw new Error('MockLedgerState.vault.payoutWallet phải là string hoặc không có.');
  }
  return {
    lockMode: lockMode as VaultLockMode,
    fixedLockAmount: bigintValue(root.fixedLockAmount, 'vault.fixedLockAmount'),
    percentRateBps: bigintValue(root.percentRateBps, 'vault.percentRateBps'),
    pendingPercentRateBps: bigintValue(root.pendingPercentRateBps, 'vault.pendingPercentRateBps'),
    hasPendingRate: booleanValue(root.hasPendingRate, 'vault.hasPendingRate'),
    netProceeds: bigintValue(root.netProceeds, 'vault.netProceeds'),
    lastPeriodRef: bigintValue(root.lastPeriodRef, 'vault.lastPeriodRef'),
    lastDistributedPrev: bigintValue(root.lastDistributedPrev, 'vault.lastDistributedPrev'),
    percentLocked: bigintValue(root.percentLocked, 'vault.percentLocked'),
    payoutWallet,
    paused: booleanValue(root.paused, 'vault.paused'),
    withdrawals: arrayValue(root.withdrawals, 'vault.withdrawals').map((raw, index) => {
      const label = `vault.withdrawals.${index}`;
      const item = record(raw, label);
      return {
        to: stringValue(item.to, `${label}.to`),
        amount: bigintValue(item.amount, `${label}.amount`),
        operator: stringValue(item.operator, `${label}.operator`),
        txHash: stringValue(item.txHash, `${label}.txHash`),
        blockNumber: integerValue(item.blockNumber, `${label}.blockNumber`),
      };
    }),
    periodCloses: arrayValue(root.periodCloses, 'vault.periodCloses').map((raw, index) => {
      const label = `vault.periodCloses.${index}`;
      const item = record(raw, label);
      return {
        periodRef: bigintValue(item.periodRef, `${label}.periodRef`),
        distributedPrev: bigintValue(item.distributedPrev, `${label}.distributedPrev`),
        rateBps: bigintValue(item.rateBps, `${label}.rateBps`),
        percentLocked: bigintValue(item.percentLocked, `${label}.percentLocked`),
        operator: stringValue(item.operator, `${label}.operator`),
        txHash: stringValue(item.txHash, `${label}.txHash`),
        blockNumber: integerValue(item.blockNumber, `${label}.blockNumber`),
        timestamp: integerValue(item.timestamp, `${label}.timestamp`),
      };
    }),
    configEvents: (root.configEvents === undefined ? [] : arrayValue(root.configEvents, 'vault.configEvents')).map(
      (raw, index) => {
        const label = `vault.configEvents.${index}`;
        const item = record(raw, label);
        if (!CONFIG_PARAMS.includes(item.param as VaultConfigParam)) {
          throw new Error(`MockLedgerState.${label}.param không hợp lệ.`);
        }
        return {
          param: item.param as VaultConfigParam,
          value: stringValue(item.value, `${label}.value`),
          txHash: stringValue(item.txHash, `${label}.txHash`),
          blockNumber: integerValue(item.blockNumber, `${label}.blockNumber`),
          timestamp: integerValue(item.timestamp, `${label}.timestamp`),
        };
      },
    ),
  };
}

export class MockLedgerMigrationError extends Error {
  constructor(detail: string) {
    super(
      `Trạng thái chain mock cũ không chuyển đổi được sang sổ dự trữ SC-06: ${detail}. ` +
        'Không tự đoán số đã chia; làm mới MockLedgerState của chain này theo runbook OP-07 ' +
        '(reset có kiểm soát) rồi nạp lại quỹ.',
    );
    this.name = 'MockLedgerMigrationError';
  }
}

function migrateLegacyDistributions(
  rawSnapshots: Record<string, unknown>,
  now: number,
): MockDistributionLedger {
  const ledger = emptyDistributionLedger();
  let maxSnapshotId = -1;
  for (const [rawId, rawSnapshot] of Object.entries(rawSnapshots)) {
    const id = Number(rawId);
    maxSnapshotId = Math.max(maxSnapshotId, id);
    const snapshot = record(rawSnapshot, `snapshots.${rawId}`);
    if (snapshot.distributable === undefined) {
      throw new MockLedgerMigrationError(`ảnh chụp ${rawId} thiếu số tiền chia (distributable)`);
    }
    const amount = bigintValue(snapshot.distributable, `snapshots.${rawId}.distributable`);
    if (amount === 0n) continue;
    if (snapshot.balances === undefined || snapshot.totalSupply === undefined) {
      throw new MockLedgerMigrationError(`ảnh chụp ${rawId} thiếu số dư tại ảnh chụp hoặc tổng cung`);
    }
    const balances = decodeBigintMap(snapshot.balances, `snapshots.${rawId}.balances`);
    const totalSupply = bigintValue(snapshot.totalSupply, `snapshots.${rawId}.totalSupply`);
    if (totalSupply === 0n) {
      throw new MockLedgerMigrationError(`ảnh chụp ${rawId} có tiền chia nhưng tổng cung bằng 0`);
    }
    const paid = new Set(stringArray(snapshot.paid ?? [], `snapshots.${rawId}.paid`));
    const claimed = [...paid].reduce(
      (sum, wallet) => sum + (amount * (balances.get(wallet) ?? 0n)) / totalSupply,
      0n,
    );
    ledger.distributions.set(id, {
      snapshotId: id,
      period: `legacy-snapshot-${id}`,
      amount,
      claimed,
      totalSupplyAt: totalSupply,
      claimDeadline: now + MOCK_CLAIM_WINDOW_MS,
      closed: false,
      paid,
    });
    ledger.totalReserved += amount - claimed;
  }
  ledger.nextDistributionId = maxSnapshotId + 1;
  return ledger;
}

export function decodeMockLedgerState(value: unknown, now: number = Date.now()): MockLedgerState {
  const root = record(value, 'state');
  const rawSnapshots = record(root.snapshots, 'snapshots');
  const distributionLedger =
    root.distributionLedger === undefined
      ? migrateLegacyDistributions(rawSnapshots, now)
      : decodeDistributionLedger(root.distributionLedger);
  const snapshots = new Map<number, MockSnapshotRecord>();
  for (const [rawId, rawSnapshot] of Object.entries(rawSnapshots)) {
    const id = Number(rawId);
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error(`MockLedgerState.snapshots có mã sai: ${rawId}.`);
    const snapshot = record(rawSnapshot, `snapshots.${rawId}`);
    snapshots.set(id, {
      balances: decodeBigintMap(snapshot.balances, `snapshots.${rawId}.balances`),
      totalSupply: bigintValue(snapshot.totalSupply, `snapshots.${rawId}.totalSupply`),
    });
  }

  const spvWallet = root.spvWallet;
  if (spvWallet !== undefined && typeof spvWallet !== 'string') {
    throw new Error('MockLedgerState.spvWallet phải là string hoặc không có.');
  }

  const whitelisted = new Set(stringArray(root.whitelisted, 'whitelisted'));
  const vault = root.vault === undefined ? createDefaultMockVaultState() : decodeVault(root.vault);
  if (root.vault === undefined) whitelisted.add(MOCK_VAULT_KEY);

  return {
    balances: decodeBigintMap(root.balances, 'balances'),
    whitelisted,
    frozen: new Set(stringArray(root.frozen, 'frozen')),
    totalSupply: bigintValue(root.totalSupply, 'totalSupply'),
    nonce: integerValue(root.nonce, 'nonce'),
    initialSupplyMinted: booleanValue(root.initialSupplyMinted, 'initialSupplyMinted'),
    spvWallet,
    wptPriceVnd: bigintValue(root.wptPriceVnd, 'wptPriceVnd'),
    priceHydrated: booleanValue(root.priceHydrated, 'priceHydrated'),
    paymentBalances: decodeBigintMap(root.paymentBalances, 'paymentBalances'),
    paymentAllowances: decodeBigintMap(root.paymentAllowances, 'paymentAllowances'),
    settledOrders: new Map(
      Object.entries(root.settledOrders === undefined ? {} : record(root.settledOrders, 'settledOrders'))
        .map(([orderId, txHash]) => [orderId, stringValue(txHash, `settledOrders.${orderId}`)]),
    ),
    snapshots,
    lastSnapshotId: integerValue(root.lastSnapshotId, 'lastSnapshotId'),
    distributionLedger,
    profitPool: bigintValue(root.profitPool, 'profitPool'),
    settlementMode: booleanValue(root.settlementMode, 'settlementMode'),
    navRate: bigintValue(root.navRate, 'navRate'),
    vault,
    paymentTransfers: (root.paymentTransfers === undefined ? [] : arrayValue(root.paymentTransfers, 'paymentTransfers')).map(
      (raw, index) => {
        const label = `paymentTransfers.${index}`;
        const item = record(raw, label);
        return {
          tag: stringValue(item.tag, `${label}.tag`),
          txHash: stringValue(item.txHash, `${label}.txHash`),
          from: stringValue(item.from, `${label}.from`),
          to: stringValue(item.to, `${label}.to`),
          value: bigintValue(item.value, `${label}.value`),
          blockNumber: integerValue(item.blockNumber, `${label}.blockNumber`),
        };
      },
    ),
  };
}

const GLOBAL_KEY = '__bidvMockLedgerState__';

type MockStateHolder = typeof globalThis & { [GLOBAL_KEY]?: MockLedgerState };

function memoryState(): MockLedgerState {
  const holder = globalThis as MockStateHolder;
  holder[GLOBAL_KEY] ??= createDefaultMockLedgerState();
  return holder[GLOBAL_KEY];
}

export const memoryMockLedgerStateStore: MockLedgerStateStore = {
  kind: 'memory',

  async read(fn) {
    return fn(memoryState());
  },

  async mutate(fn) {
    const holder = globalThis as MockStateHolder;
    const working = cloneMockLedgerState(memoryState());
    const result = fn(working);
    holder[GLOBAL_KEY] = working;
    return result;
  },

  resetForTest() {
    const holder = globalThis as MockStateHolder;
    delete holder[GLOBAL_KEY];
  },
};
