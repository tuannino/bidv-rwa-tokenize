import type { ChainKey, TxResult, TxStatus } from '@bidv/shared';

export type { ChainKey, TxResult, TxStatus };

export const MAX_TOKEN_WALLETS = 5_000;

export interface TokenInfo {
  name: string;
  symbol: string;
  decimals: number;
  totalSupply: bigint;
}

export interface TokenWalletList {
  wallets: Array<{ wallet: string; balance: bigint }>;
  truncated: boolean;
  asOfBlock: bigint | null;
}

export type TransferCheck = { allowed: true } | { allowed: false; reason: string };

export interface SnapshotResult {
  tx: TxResult;
  snapshotId: number;
}

export type VaultLockMode = 'UNSET' | 'FIXED' | 'PERCENT';

export interface VaultStatus {
  address: string;
  wptBalance: bigint;
  vndbBalance: bigint;
  lockMode: VaultLockMode;
  fixedLockAmount: bigint;
  percentRateBps: bigint;
  pendingPercentRateBps: bigint | null;
  netProceeds: bigint;
  lockedAmount: bigint;
  withdrawable: bigint;
  lastPeriodRef: bigint;
  lastDistributedPrev: bigint;
  percentLocked: bigint;
  payoutWallet: string | null;
  withdrawalsPaused: boolean;
}

export interface VaultPeriodClose {
  periodRef: bigint;
  distributedPrev: bigint;
  rateBps: bigint;
  percentLocked: bigint;
  operator: string;
  txHash: string;
  blockNumber: bigint;
  timestamp: number;
}

export interface VaultWithdrawal {
  to: string;
  amount: bigint;
  operator: string;
  txHash: string;
  blockNumber: bigint;
  logIndex: number;
}

export interface VaultWithdrawalReceipt {
  txHash: string;
  status: 'CONFIRMED' | 'FAILED';
  withdrawals: VaultWithdrawal[];
}

export interface VaultWithdrawalFilter {
  fromBlock: bigint;
  to?: string;
  amount?: bigint;
}

export type VaultConfigParam = 'LOCK_MODE' | 'PERCENT_RATE' | 'PENDING_PERCENT_RATE' | 'FIXED_LOCK' | 'PAYOUT_WALLET';

export interface VaultConfigEvent {
  param: VaultConfigParam;
  value: string;
  txHash: string;
  blockNumber: bigint;
  logIndex: number;
  timestamp: number;
}

export interface ILedgerVault {
  vaultStatus(): Promise<VaultStatus | null>;
  vaultPeriodCloses(limit: number): Promise<VaultPeriodClose[]>;
  closeVaultPeriod(periodRef: bigint, distributedPrev: bigint): Promise<TxResult>;
  findVaultPeriodClose(periodRef: bigint, hintTxHash?: string): Promise<VaultPeriodClose | null>;
  setVaultPercentRate(bps: bigint): Promise<TxResult>;
  setVaultFixedLock(amount: bigint): Promise<TxResult>;
  setVaultLockMode(mode: Exclude<VaultLockMode, 'UNSET'>): Promise<TxResult>;
  setVaultPayoutWallet(wallet: string): Promise<TxResult>;
  withdrawFromVault(amount: bigint): Promise<TxResult>;
  findVaultWithdrawals(filter: VaultWithdrawalFilter): Promise<VaultWithdrawal[]>;
  vaultWithdrawalReceipt(txHash: string): Promise<VaultWithdrawalReceipt | null>;
  vaultConfigEvents(filter?: { fromBlock?: bigint }): Promise<VaultConfigEvent[]>;
  hasPendingSignerTx(): Promise<boolean>;
  txReceiptStatus(txHash: string): Promise<TxReceiptStatus>;
}

export type TxReceiptStatus = 'PENDING' | 'CONFIRMED' | 'FAILED' | 'UNKNOWN';

export interface ILedgerCompliance {
  whitelist(wallet: string): Promise<TxResult>;
  isWhitelisted(wallet: string): Promise<boolean>;
  freeze(wallet: string, frozen: boolean): Promise<TxResult>;
  isFrozen(wallet: string): Promise<boolean>;

  canTransfer(from: string, to: string, amount: bigint): Promise<TransferCheck>;
}

export interface ILedgerIssuance {
  mint(to: string, amount: bigint): Promise<TxResult>;
  burn(from: string, amount: bigint): Promise<TxResult>;
  transfer(from: string, to: string, amount: bigint): Promise<TxResult>;
  forcedTransfer(from: string, to: string, amount: bigint): Promise<TxResult>;

  mintInitialSupply(to: string, amount: bigint): Promise<TxResult>;
  isInitialSupplyMinted(): Promise<boolean>;

  spvWallet(): Promise<string | null>;
}

export interface ILedgerPurchase {
  quotePurchase(wptAmount: bigint): Promise<bigint>;

  setPurchasePrice(pricePerWpt: bigint): Promise<TxResult>;

  paymentBalanceOf(wallet: string): Promise<bigint>;
  paymentAllowanceOf(owner: string): Promise<bigint>;
  wptAllowanceOf(owner: string): Promise<bigint>;
  findOrderSettlement(orderId: string): Promise<OrderSettlementLookup>;
  latestBlockTimestamp(): Promise<bigint>;
  permitDomain(token: PermitToken): Promise<PermitDomain>;
  permitNonce(token: PermitToken, owner: string): Promise<bigint>;
  mintPayment(to: string, amount: bigint): Promise<TxResult>;
  executePurchase(order: SettlementOrder): Promise<TxResult>;

  executeSale(order: SettlementOrder): Promise<TxResult>;
}

export interface PaymentTransferLog {
  from: string;
  to: string;
  value: bigint;
}

export interface PaymentTransferEvidence {
  status: TxReceiptStatus;
  txFrom: string | null;
  input: `0x${string}` | null;
  transfers: PaymentTransferLog[];
}

export interface PaymentTransferQuery {
  from: string;
  to: string;
  value: bigint;
  tag: `0x${string}`;
  fromBlock: bigint;
}

export interface ILedgerPaymentTransfer {
  paymentTxSender(txHash: string): Promise<string | null>;
  paymentTransferReceipt(txHash: string): Promise<PaymentTransferEvidence>;
  findPaymentTransferByTag(query: PaymentTransferQuery): Promise<{ txHash: string; blockNumber: bigint } | null>;
  mockTransferPayment?(from: string, to: string, amount: bigint, tag: `0x${string}`): Promise<TxResult>;
}

export interface SettlementOrder {
  orderId: string;
  investor: string;
  wptAmount: bigint;
  vndAmount: bigint;
  permit?: SettlementPermit;
}

export interface SettlementPermit {
  value: bigint;
  deadline: bigint;
  v: number;
  r: `0x${string}`;
  s: `0x${string}`;
}

export type PermitToken = 'payment' | 'project';

export interface PermitDomain {
  fields: `0x${string}`;
  name: string;
  version: string;
  chainId: bigint;
  verifyingContract: string;
  salt: `0x${string}`;
  extensions: readonly bigint[];
}

export type OrderSettlementLookup =
  | { status: 'NOT_SETTLED' }
  | { status: 'SETTLED'; txHash: string; blockNumber: bigint }
  | { status: 'SETTLED_TX_UNKNOWN' };

export interface ILedgerSnapshot {
  takeSnapshot(): Promise<SnapshotResult>;
  balanceOfAt(wallet: string, snapshotId: number): Promise<bigint>;
  totalSupplyAt(snapshotId: number): Promise<bigint>;
}

export interface ChainDistribution {
  distributor: string;
  distributionId: number;
  snapshotId: number;
  amount: bigint;
  claimed: bigint;
  totalSupplyAt: bigint;
  claimDeadline: Date;
  expired: boolean;
  closed: boolean;
}

export interface ILedgerDistribution {
  profitPoolBalance(): Promise<bigint>;
  unallocatedProfit(): Promise<bigint>;
  reservedProfit(): Promise<bigint>;
  openDistribution(periodKey: string): Promise<TxResult>;
  findDistribution(periodKey: string): Promise<ChainDistribution | null>;
  distributionState(distributionId: number): Promise<ChainDistribution>;
  distributeBatch(distributionId: number, wallets: readonly string[]): Promise<TxResult>;
  isDistributionPaid(distributionId: number, wallet: string): Promise<boolean>;
  closeDistribution(distributionId: number): Promise<TxResult>;
}

export interface ILedgerSettlement {
  setSettlementMode(enabled: boolean): Promise<TxResult>;
  isSettlementMode(): Promise<boolean>;
  setNavRate(rate: bigint): Promise<TxResult>;
  navRate(): Promise<bigint>;
}

export interface ILedgerRead {
  balanceOf(wallet: string): Promise<bigint>;
  listTokenWallets(): Promise<TokenWalletList>;
  tokenInfo(): Promise<TokenInfo>;
  waitReceipt(txHash: string, timeoutMs?: number): Promise<TxResult>;
  isTransactionKnown(txHash: string): Promise<boolean>;
  latestBlockNumber(): Promise<bigint>;
}

export type CustodyCallOperation = 'mint' | 'mintInitialSupply' | 'burn';

export interface ILedgerCustodyCall {
  projectTokenRolesOf?(account: string): Promise<{ minter: boolean; agent: boolean }>;
  prepareContractCall?(
    operation: CustodyCallOperation,
    args: readonly [wallet: string, amount: bigint],
    from: string,
  ): Promise<{ to: string; data: string }>;
  transactionCallOf?(txHash: string): Promise<{ from: string; to: string | null; input: string } | null>;
}

export interface ILedgerPort
  extends ILedgerCompliance,
    ILedgerIssuance,
    ILedgerPurchase,
    ILedgerSnapshot,
    ILedgerDistribution,
    ILedgerSettlement,
    ILedgerVault,
    ILedgerPaymentTransfer,
    ILedgerCustodyCall,
    ILedgerRead {
  readonly chain: ChainKey;
}

export const DEFAULT_RECEIPT_TIMEOUT_MS = 30_000;

export const EVM_RECEIPT_TIMEOUT_MS = 90_000;

export function receiptTimeoutFor(chain: ChainKey): number {
  switch (chain) {
    case 'evm':
      return EVM_RECEIPT_TIMEOUT_MS;
    case 'hardhat-local':
    case 'stellar':
    case 'mock':
      return DEFAULT_RECEIPT_TIMEOUT_MS;
  }
}

export class LedgerError extends Error {
  readonly chain: ChainKey;
  readonly operation: string;
  readonly reverted: boolean;

  constructor(
    chain: ChainKey,
    operation: string,
    message: string,
    options?: { cause?: unknown; reverted?: boolean },
  ) {
    super(message, options);
    this.name = 'LedgerError';
    this.chain = chain;
    this.operation = operation;
    this.reverted = options?.reverted ?? false;
  }
}

export class LedgerNotImplementedError extends LedgerError {
  constructor(chain: ChainKey, operation: string, hint: string) {
    super(chain, operation, `"${operation}" chưa hiện thực cho chain "${chain}". ${hint}`);
    this.name = 'LedgerNotImplementedError';
  }
}

export function assertPositiveAmount(chain: ChainKey, operation: string, amount: bigint): void {
  if (amount <= 0n) {
    throw new LedgerError(chain, operation, 'Số lượng phải lớn hơn 0.');
  }
}
