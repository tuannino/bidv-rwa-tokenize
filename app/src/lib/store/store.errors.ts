export type StoreKind = 'memory' | 'prisma';

export class UniqueConstraintError extends Error {
  readonly table: string;
  readonly columns: readonly string[];

  constructor(table: string, columns: readonly string[], hint?: string) {
    super(
      `Đã có dòng khác trong "${table}" với cùng ${columns.map((c) => `"${c}"`).join(' + ')}.` +
        (hint ? ` ${hint}` : ''),
    );
    this.name = 'UniqueConstraintError';
    this.table = table;
    this.columns = columns;
  }
}

export class InvalidStatusError extends Error {
  readonly table: string;
  readonly value: string;
  readonly allowed: readonly string[];

  constructor(table: string, value: string, allowed: readonly string[]) {
    super(
      `Trạng thái "${value}" không hợp lệ cho "${table}". ` +
        `Giá trị được phép: ${allowed.join(', ')}.`,
    );
    this.name = 'InvalidStatusError';
    this.table = table;
    this.value = value;
    this.allowed = allowed;
  }
}

export class ForeignKeyError extends Error {
  readonly table: string;
  readonly column: string;

  constructor(table: string, column: string, hint?: string) {
    super(`"${table}"."${column}" trỏ tới một dòng không tồn tại.` + (hint ? ` ${hint}` : ''));
    this.name = 'ForeignKeyError';
    this.table = table;
    this.column = column;
  }
}

export class StoreUsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StoreUsageError';
  }
}

export function assertStatus<T extends string>(
  table: string,
  allowed: readonly T[],
  value: string,
): T {
  if (!(allowed as readonly string[]).includes(value)) {
    throw new InvalidStatusError(table, value, allowed);
  }
  return value as T;
}

const MAX_AMOUNT_DIGITS = 78;

export function assertAmount(field: string, value: string): string {
  if (!/^\d+$/.test(value)) {
    throw new StoreUsageError(
      `"${field}" phải là chuỗi chữ số nguyên không âm (đơn vị nhỏ nhất của token), nhận được "${value}". ` +
        'Số tiền đi qua biên máy chủ dạng CHUỖI vì bigint không JSON-hoá được.',
    );
  }
  if (value.length > MAX_AMOUNT_DIGITS) {
    throw new StoreUsageError(
      `"${field}" có ${value.length} chữ số, vượt giới hạn ${MAX_AMOUNT_DIGITS} của Decimal(78, 0).`,
    );
  }
  return value;
}

export function assertSnapshotId(value: number): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new StoreUsageError(
      `snapshotId phải là số nguyên >= 1 (mã snapshot của contract bắt đầu từ 1), nhận được ${value}.`,
    );
  }
  return value;
}

export const MAX_BULK_ROWS = 1000;

export function assertBulkSize(field: string, count: number): void {
  if (count === 0) {
    throw new StoreUsageError(`"${field}" rỗng — không có gì để ghi.`);
  }
  if (count > MAX_BULK_ROWS) {
    throw new StoreUsageError(
      `"${field}" có ${count} dòng, vượt giới hạn ${MAX_BULK_ROWS} dòng một lời gọi. ` +
        'Chia lô ở tầng nghiệp vụ rồi gọi nhiều lần.',
    );
  }
}

export function assertNoDuplicateWallet(
  table: string,
  column: string,
  wallets: readonly string[],
): void {
  const seen = new Map<string, string>();
  for (const wallet of wallets) {
    const key = wallet.toLowerCase();
    const previous = seen.get(key);
    if (previous !== undefined) {
      throw new UniqueConstraintError(
        table,
        [column],
        `Trong cùng một lô có hai lần ví này: "${previous}" và "${wallet}".`,
      );
    }
    seen.set(key, wallet);
  }
}

const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';

export const UNIQUE_CONSTRAINTS: Readonly<
  Record<string, { table: string; columns: readonly string[] }>
> = {
  PurchaseOrder_txHash_key: { table: 'PurchaseOrder', columns: ['txHash'] },
  PurchaseOrder_investorWallet_clientRequestId_key: {
    table: 'PurchaseOrder',
    columns: ['investorWallet', 'clientRequestId'],
  },
  DistributionPeriod_periodKey_key: { table: 'DistributionPeriod', columns: ['periodKey'] },
  DistributionPeriod_activeChain_key: { table: 'DistributionPeriod', columns: ['activeChain'] },
  DistributionPayout_periodId_investorWallet_key: {
    table: 'DistributionPayout',
    columns: ['periodId', 'investorWallet'],
  },
  SettlementCase_roundId_holderWallet_key: {
    table: 'SettlementCase',
    columns: ['roundId', 'holderWallet'],
  },
  SettlementRound_activeChain_key: { table: 'SettlementRound', columns: ['activeChain'] },
  KeeperRun_jobName_periodKey_key: { table: 'KeeperRun', columns: ['jobName', 'periodKey'] },
  Project_tokenSymbol_chain_key: { table: 'Project', columns: ['tokenSymbol', 'chain'] },
  TokenRequest_txHash_key: { table: 'TokenRequest', columns: ['txHash'] },
  WithdrawRequest_chain_clientRequestId_key: {
    table: 'WithdrawRequest',
    columns: ['chain', 'clientRequestId'],
  },
  WithdrawRequest_activeChain_key: { table: 'WithdrawRequest', columns: ['activeChain'] },
  WithdrawRequest_txHash_key: { table: 'WithdrawRequest', columns: ['txHash'] },
  PaymentWithdrawRequest_chain_fromWalletKey_clientRequestId_key: {
    table: 'PaymentWithdrawRequest',
    columns: ['chain', 'fromWalletKey', 'clientRequestId'],
  },
  PaymentWithdrawRequest_activeWallet_key: { table: 'PaymentWithdrawRequest', columns: ['activeWallet'] },
  PaymentWithdrawRequest_chain_completedTxHash_key: {
    table: 'PaymentWithdrawRequest',
    columns: ['chain', 'completedTxHash'],
  },
};

export const FOREIGN_KEYS: Readonly<Record<string, { table: string; column: string }>> = {
  DistributionPayout_periodId_fkey: { table: 'DistributionPayout', column: 'periodId' },
  SettlementCase_roundId_fkey: { table: 'SettlementCase', column: 'roundId' },
};

export async function mapPgConstraintError<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const detail = error as { code?: string; constraint?: string };
    const constraint = detail?.constraint;

    if (detail?.code === PG_UNIQUE_VIOLATION) {
      const known = constraint ? UNIQUE_CONSTRAINTS[constraint] : undefined;
      if (known) throw new UniqueConstraintError(known.table, known.columns);

      throw new UniqueConstraintError(
        '(chưa khai trong UNIQUE_CONSTRAINTS)',
        [constraint ?? '(không rõ)'],
        `Bổ sung ràng buộc "${constraint}" vào UNIQUE_CONSTRAINTS trong store.errors.ts.`,
      );
    }

    if (detail?.code === PG_FOREIGN_KEY_VIOLATION) {
      const known = constraint ? FOREIGN_KEYS[constraint] : undefined;
      if (known) throw new ForeignKeyError(known.table, known.column);
      throw new ForeignKeyError(
        '(chưa khai trong FOREIGN_KEYS)',
        constraint ?? '(không rõ)',
        `Bổ sung khoá ngoài "${constraint}" vào FOREIGN_KEYS trong store.errors.ts.`,
      );
    }

    throw error;
  }
}
