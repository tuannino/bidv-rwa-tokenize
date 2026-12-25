export type ErrorCode =
  | 'FORBIDDEN'
  | 'VALIDATION'
  | 'NOT_WHITELISTED'
  | 'LEDGER'
  | 'SIGNER'
  | 'PROVIDER'
  | 'INSUFFICIENT_PAYMENT_BALANCE'
  | 'INSUFFICIENT_ALLOWANCE'
  | 'INSUFFICIENT_SUPPLY'
  | 'INSUFFICIENT_HOLDING'
  | 'INSUFFICIENT_SELLER_LIQUIDITY'
  | 'ORDER_STATE'
  | 'PRICE_CHANGED'
  | 'INSUFFICIENT_PROFIT_POOL'
  | 'NO_CIRCULATING_SUPPLY'
  | 'PERIOD_STATE'
  | 'ISSUANCE_CAP'
  | 'REQUEST_CHECK'
  | 'REQUEST_STATE'
  | 'SELF_APPROVAL'
  | 'PAYMENT_MINT_LIMIT'
  | 'VAULT_BUSY'
  | 'WITHDRAW_STATE'
  | 'WALLET_NOT_BOUND'
  | 'UNKNOWN';

export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; error: string; fieldErrors?: Record<string, string[]> };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });

export const err = <T = never>(
  code: ErrorCode,
  error: string,
  fieldErrors?: Record<string, string[]>,
): Result<T> => ({ ok: false, code, error, fieldErrors });

export const httpStatusFor: Record<ErrorCode, number> = {
  FORBIDDEN: 403,
  VALIDATION: 400,
  NOT_WHITELISTED: 409,
  LEDGER: 502,
  SIGNER: 503,
  PROVIDER: 502,

  INSUFFICIENT_PAYMENT_BALANCE: 409,
  INSUFFICIENT_ALLOWANCE: 409,
  INSUFFICIENT_SUPPLY: 409,
  INSUFFICIENT_HOLDING: 409,
  INSUFFICIENT_SELLER_LIQUIDITY: 409,
  ORDER_STATE: 409,
  PRICE_CHANGED: 409,

  INSUFFICIENT_PROFIT_POOL: 409,
  NO_CIRCULATING_SUPPLY: 409,
  PERIOD_STATE: 409,

  ISSUANCE_CAP: 409,
  REQUEST_CHECK: 409,
  REQUEST_STATE: 409,
  SELF_APPROVAL: 403,
  PAYMENT_MINT_LIMIT: 409,
  VAULT_BUSY: 409,
  WITHDRAW_STATE: 409,
  WALLET_NOT_BOUND: 403,

  UNKNOWN: 500,
};
