import { isChainKey, type ChainKey } from '@bidv/shared';
import type { Role } from '@/lib/rbac';
import type { NewAudit } from './store.port';
import { assertStatus, StoreUsageError, type StoreKind } from './store.errors';

export const TOKEN_REQUEST_TYPES = ['MINT', 'BURN'] as const;
export type TokenRequestType = (typeof TOKEN_REQUEST_TYPES)[number];

export const TOKEN_REQUEST_BURN_SOURCES = ['UNDISTRIBUTED', 'TOTAL_SUPPLY'] as const;
export type TokenRequestBurnSource = (typeof TOKEN_REQUEST_BURN_SOURCES)[number];

export const TOKEN_REQUEST_STATUSES = [
  'PENDING',
  'EXECUTING',
  'COMPLETED',
  'REJECTED',
  'FAILED',
] as const;
export type TokenRequestStatus = (typeof TOKEN_REQUEST_STATUSES)[number];

export const TOKEN_REQUEST_TRANSITIONS: Readonly<
  Partial<Record<TokenRequestStatus, readonly TokenRequestStatus[]>>
> = {
  PENDING: ['EXECUTING', 'REJECTED'],
  EXECUTING: ['COMPLETED', 'FAILED'],
};

export const assertTokenRequestStatus = (value: string): TokenRequestStatus =>
  assertStatus('TokenRequest', TOKEN_REQUEST_STATUSES, value);

export const assertTokenRequestType = (value: string): TokenRequestType =>
  assertStatus('TokenRequest.type', TOKEN_REQUEST_TYPES, value);

export const assertTokenRequestBurnSource = (value: string): TokenRequestBurnSource =>
  assertStatus('TokenRequest.burnSource', TOKEN_REQUEST_BURN_SOURCES, value);

export function assertTokenRequestTransition(
  from: readonly TokenRequestStatus[],
  to: TokenRequestStatus,
): void {
  if (from.length === 0) {
    throw new StoreUsageError('"from" rỗng — phải nêu trạng thái nguồn được phép.');
  }
  for (const source of from) {
    if (!TOKEN_REQUEST_TRANSITIONS[source]?.includes(to)) {
      throw new StoreUsageError(
        `Chuyển "${source}" → "${to}" không hợp lệ cho yêu cầu Mint/Burn: trạng thái chỉ đi một chiều.`,
      );
    }
  }
}

export const TOKEN_REQUEST_CUSTODIES = ['SERVER', 'FIREBLOCKS'] as const;
export type TokenRequestCustody = (typeof TOKEN_REQUEST_CUSTODIES)[number];

export const assertTokenRequestCustody = (value: string): TokenRequestCustody =>
  assertStatus('TokenRequest.custody', TOKEN_REQUEST_CUSTODIES, value);

export interface TokenRequestCustodyContext {
  configRef: string;
  vaultId: string;
  address: string;
  assetId: string;
  chain: ChainKey;
  contract: string | null;
  callDataHash: string | null;
}

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';
const isTextOrNull = (value: unknown): value is string | null => value === null || isText(value);

export function parseCustodyContext(raw: string | null): TokenRequestCustodyContext | null {
  if (raw === null) return null;
  let value: Record<string, unknown>;
  try {
    value = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new StoreUsageError('TokenRequest.custodyContext không phải JSON.');
  }
  if (
    !value ||
    !isText(value.configRef) ||
    !isText(value.vaultId) ||
    !isText(value.address) ||
    !isText(value.assetId) ||
    !isText(value.chain) ||
    !isChainKey(value.chain) ||
    !isTextOrNull(value.contract) ||
    !isTextOrNull(value.callDataHash)
  ) {
    throw new StoreUsageError('TokenRequest.custodyContext sai dạng bối cảnh ký Fireblocks.');
  }
  return {
    configRef: value.configRef,
    vaultId: value.vaultId,
    address: value.address,
    assetId: value.assetId,
    chain: value.chain,
    contract: value.contract,
    callDataHash: value.callDataHash,
  };
}

export function serializeCustodyContext(context: TokenRequestCustodyContext): string {
  const text = JSON.stringify({
    configRef: context.configRef,
    vaultId: context.vaultId,
    address: context.address,
    assetId: context.assetId,
    chain: context.chain,
    contract: context.contract,
    callDataHash: context.callDataHash,
  });
  parseCustodyContext(text);
  return text;
}

export const DECISION_STATUSES: readonly TokenRequestStatus[] = ['EXECUTING', 'REJECTED'];
export const OUTCOME_STATUSES: readonly TokenRequestStatus[] = ['COMPLETED', 'FAILED'];

export const APPROVAL_HISTORY_LIMIT = 50;

export interface TokenRequestRecord {
  id: string;
  chain: ChainKey;
  tokenSymbol: string;
  type: TokenRequestType;
  amount: string;
  burnSource: TokenRequestBurnSource | null;
  wallet: string;
  reason: string;
  documentRef: string | null;
  effectiveDate: string | null;
  note: string | null;
  makerId: string;
  makerRole: Role;
  checkerId: string | null;
  checkerRole: Role | null;
  status: TokenRequestStatus;
  rejectReason: string | null;
  failureReason: string | null;
  txHash: string | null;
  custody: TokenRequestCustody;
  custodyTxId: string | null;
  custodyContext: TokenRequestCustodyContext | null;
  createdAt: string;
  decidedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
}

export interface NewTokenRequest {
  chain: ChainKey;
  tokenSymbol: string;
  type: TokenRequestType;
  amount: string;
  burnSource?: TokenRequestBurnSource | null;
  wallet: string;
  reason: string;
  documentRef?: string | null;
  effectiveDate?: string | null;
  note?: string | null;
  makerId: string;
  makerRole: Role;
}

export interface TokenRequestTransition {
  id: string;
  from: readonly TokenRequestStatus[];
  to: TokenRequestStatus;
  checkerId?: string;
  checkerRole?: Role;
  rejectReason?: string;
  failureReason?: string;
  txHash?: string;
  custody?: TokenRequestCustody;
  custodyContext?: TokenRequestCustodyContext;
}

export interface TokenRequestFinalization {
  id: string;
  to: Extract<TokenRequestStatus, 'COMPLETED' | 'FAILED'>;
  txHash?: string;
  failureReason?: string;
  markIssuedProjectId?: string;
  audits: readonly NewAudit[];
}

export interface ITokenRequestStore {
  readonly kind: StoreKind;

  createRequest(request: NewTokenRequest): Promise<TokenRequestRecord>;
  findRequest(id: string): Promise<TokenRequestRecord | null>;

  transitionRequest(transition: TokenRequestTransition): Promise<TokenRequestRecord | null>;

  attachRequestTxHash(input: { id: string; txHash: string }): Promise<TokenRequestRecord | null>;

  attachCustodyTxId(input: { id: string; custodyTxId: string }): Promise<TokenRequestRecord | null>;

  setCustodyCall(input: { id: string; contract: string; callDataHash: string }): Promise<TokenRequestRecord | null>;

  claimTxHash(input: { id: string; txHash: string }): Promise<TokenRequestRecord | null>;

  finalizeTokenRequest(input: TokenRequestFinalization): Promise<TokenRequestRecord | null>;

  listRequests(options?: {
    chain?: ChainKey;
    tokenSymbol?: string;
    type?: TokenRequestType;
    status?: TokenRequestStatus;
    makerId?: string;
    decided?: boolean;
    limit?: number;
  }): Promise<TokenRequestRecord[]>;

  countRequests(options: {
    chain?: ChainKey;
    status: TokenRequestStatus;
    makerId?: string;
    excludeMakerId?: string;
    type?: TokenRequestType;
    decidedFrom?: string;
  }): Promise<number>;
}
