import 'server-only';

import type { ChainKey } from '@bidv/shared';
import { chainFamily } from '@/lib/chains/registry';
import { serverEnv } from '@/lib/config/env';
import { getBankSigner } from '@/lib/signer';
import type { ISigner } from '@/lib/signer';
import { readIssuePriceVnd } from '@/lib/store/config-values';
import { getChainEventStore } from '@/lib/store';
import { createEvmLedger } from './evm.adapter';
import { memoryMockLedgerStateStore } from './mock-state.store';
import { createMockLedger } from './mock.adapter';
import { createPostgresMockLedgerStateStore } from './postgres-mock-state.store';
import { createStellarLedger } from './stellar.adapter';
import type { ILedgerPort } from './ledger.port';

export {
  DEFAULT_RECEIPT_TIMEOUT_MS,
  MAX_TOKEN_WALLETS,
  EVM_RECEIPT_TIMEOUT_MS,
  receiptTimeoutFor,
  LedgerError,
  LedgerNotImplementedError,
  type ILedgerPort,
  type ILedgerCompliance,
  type ILedgerIssuance,
  type ILedgerPurchase,
  type ILedgerSnapshot,
  type ILedgerDistribution,
  type ILedgerSettlement,
  type ILedgerVault,
  type ILedgerPaymentTransfer,
  type ILedgerRead,
  type PaymentTransferEvidence,
  type PaymentTransferLog,
  type PaymentTransferQuery,
  type ChainDistribution,
  type PermitDomain,
  type PermitToken,
  type SettlementPermit,
  type SnapshotResult,
  type TokenInfo,
  type TokenWalletList,
  type TransferCheck,
  type VaultConfigEvent,
  type VaultConfigParam,
  type TxReceiptStatus,
  type VaultLockMode,
  type VaultPeriodClose,
  type VaultStatus,
  type VaultWithdrawal,
  type VaultWithdrawalFilter,
  type VaultWithdrawalReceipt,
  type TxResult,
  type TxStatus,
  type CustodyCallOperation,
} from './ledger.port';
export { InvalidAddressError, normalizeEvmAddress } from './address';
export { resetMockLedger } from './mock.adapter';

export function getMockLedgerStateStore(chain: ChainKey) {
  return serverEnv().useMockDb
    ? memoryMockLedgerStateStore
    : createPostgresMockLedgerStateStore(chain);
}

export function getLedger(chain: ChainKey, signer: ISigner = getBankSigner(chain)): ILedgerPort {
  switch (chainFamily(chain)) {
    case 'mock':
      return createMockLedger(chain, {
        readInitialPrice: () => readIssuePriceVnd(chain),
        stateStore: getMockLedgerStateStore(chain),
        readOperator: () => signer.getAddress(),
      });
    case 'evm':
      return createEvmLedger(chain, signer, { eventStore: getChainEventStore() });
    case 'stellar':
      return createStellarLedger(chain);
  }
}
