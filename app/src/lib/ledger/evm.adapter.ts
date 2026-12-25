import 'server-only';

import {
  BaseError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  getAbiItem,
  http,
  keccak256,
  parseEventLogs,
  toFunctionSelector,
  TransactionNotFoundError,
  TransactionReceiptNotFoundError,
  toBytes,
  type Abi,
  type Account,
  type Hex,
  type PublicClient,
  type WalletClient,
} from 'viem';
import {
  addressBook,
  findContractAddress,
  getContractAddress,
  identityRegistryAbi,
  modularComplianceAbi,
  orderRefFromOrderId,
  orderSettlementAbi,
  profitDistributorAbi,
  projectTokenAbi,
  spvPaymentVaultAbi,
  VIETNAM_COUNTRY_CODE,
  vndTokenAbi,
  type ChainKey,
  type ContractName,
} from '@bidv/shared';
import { logsRpcUrlFor, rpcUrlFor, viemChainFor } from '@/lib/chains/registry';
import { serverEnv } from '@/lib/config/env';
import { createEventIndex, type LiveIndexedEvent } from '@/lib/indexer/event-index';
import type { ISigner } from '@/lib/signer';
import { createMemoryChainEventStore } from '@/lib/store/memory.chain-event.store';
import type { IChainEventStore, IndexerScope } from '@/lib/store/chain-event.store.port';
import { normalizeEvmAddress } from './address';
import { decodeEvmLogs } from './evm-log-decode';
import {
  LedgerError,
  LedgerNotImplementedError,
  MAX_TOKEN_WALLETS,
  assertPositiveAmount,
  receiptTimeoutFor,
  type ChainDistribution,
  type ILedgerPort,
  type PermitToken,
  type SettlementOrder,
  type SnapshotResult,
  type TokenInfo,
  type TransferCheck,
  type TxResult,
  type VaultConfigEvent,
  type VaultLockMode,
  type VaultPeriodClose,
  type VaultWithdrawal,
} from './ledger.port';
import { inputCarriesTag } from './payment-tag';

const REVERT_MESSAGES: Record<string, string> = {
  'token dang tam dung': 'Token đang tạm dừng chuyển nhượng.',
  'ben gui bi bang': 'Ví bên gửi đang bị đóng băng.',
  'ben nhan bi bang': 'Ví bên nhận đang bị đóng băng.',
  'ben gui chua KYC': 'Ví bên gửi chưa KYC/whitelist.',
  'ben nhan chua KYC': 'Ví bên nhận chưa KYC/whitelist.',
  'phat hanh cho vi chua KYC': 'Không phát hành được cho ví chưa KYC/whitelist.',
  'clawback: to chua KYC': 'Ví nhận trong lệnh thu hồi chưa KYC/whitelist.',

  'Snapshot: id la 0': 'Mã snapshot không hợp lệ (0). Mã phải lấy từ kết quả takeSnapshot().',
  'Snapshot: id chua ton tai':
    'Mã snapshot chưa tồn tại trên chuỗi. Mã phải lấy từ kết quả takeSnapshot().',

  'khong co WPT dang luu hanh': 'Tổng cung WPT tại thời điểm chốt bằng 0, không có quyền để chia.',
  'ky khong ton tai': 'Kỳ chia lợi nhuận không tồn tại.',
  'chua het han nhan': 'Chưa hết thời hạn nhận lợi nhuận của kỳ này.',
  'khong con du': 'Kỳ chia này không còn phần dư để quét.',
  EmptyPeriod: 'Mã kỳ chia không được để trống.',
  DuplicatePeriod: 'Mã kỳ chia này đã dùng trên chuỗi; mỗi mã chỉ tạo được một kỳ.',
  NothingToDistribute: 'Quỹ chia lợi nhuận không có phần chưa phân bổ nào để mở kỳ.',
  DistributionClosed: 'Kỳ chia đã đóng; phần chưa trả đã trở về quỹ chưa phân bổ.',
  ClaimWindowEnded: 'Kỳ chia đã hết thời hạn nhận.',
  DistributionOverdrawn: 'Lô chia vượt phần còn lại của kỳ.',
  SafeERC20FailedOperation:
    'Chuyển VNDB thất bại, thường là hợp đồng thiếu số dư hoặc thiếu ủy quyền.',

  'dang tam dung': 'Chức năng hoàn vốn đang tạm dừng.',
  'thieu thanh khoan VND': 'Hợp đồng hoàn vốn không đủ thanh khoản VNDB.',
  'chua KYC': 'Ví chưa KYC/whitelist.',

  AccessControlUnauthorizedAccount:
    'Ví ký giao dịch không có quyền on-chain cho thao tác này (thiếu role).',
  ERC20InsufficientBalance: 'Số dư token không đủ cho thao tác này.',
  ERC20InsufficientAllowance:
    'Mức ủy quyền VNDB/WPT của ví nhà đầu tư không đủ; chủ ví phải approve cho OrderSettlement trước.',
  ERC20InvalidReceiver: 'Địa chỉ nhận không hợp lệ.',

  InitialSupplyAlreadyMinted: 'Nguồn cung ban đầu đã được phát hành.',
  InitialSupplyNotMinted: 'Nguồn cung ban đầu chưa được phát hành.',
  MintTargetNotSpv: 'Ví nhận không trùng với ví SPV đã đăng ký.',
  SupplyCapExceeded: 'Tổng cung sau phát hành vượt trần cố định của hợp đồng.',
  InvalidSupplyCap: 'Trần nguồn cung khi triển khai phải lớn hơn 0.',
  ZeroAddress: 'Địa chỉ ví SPV không được là địa chỉ 0.',
  ZeroAmount: 'Số lượng phát hành phải lớn hơn 0.',
  TokenPaused: 'Token đang tạm dừng chuyển nhượng.',
  WalletFrozen: 'Ví tham gia giao dịch đang bị đóng băng.',
  IdentityRegistryNotSet: 'ProjectToken chưa được nối với sổ danh tính ERC-3643.',
  ComplianceNotSet: 'ProjectToken chưa được nối với bộ luật tuân thủ ERC-3643.',
  IdentityNotVerified: 'Ví chưa được xác minh trong sổ danh tính ERC-3643.',
  ComplianceRejected: 'Bộ luật tuân thủ ERC-3643 từ chối giao dịch.',
  InsufficientUnfrozenTokens: 'Số WPT khả dụng không đủ vì một phần số dư đang bị đóng băng.',
  ZeroPrice: 'Giá một WPT phải lớn hơn 0.',
  ZeroOrderRef: 'Mã lệnh không được để trống.',
  OrderAlreadySettled: 'Mã lệnh này đã được quyết toán.',
  AmountPriceMismatch: 'Thành tiền VNDB không khớp số lượng WPT nhân đơn giá.',
  InvalidLockMode: 'Không thể đặt chế độ khoá về Chưa cấu hình.',
  RateTooHigh: 'Tỷ lệ khoá không được vượt 100%.',
  InvalidPeriodRef: 'Mã kỳ phải tăng tuần tự và không được chốt lại kỳ cũ.',
  PayoutWalletNotSet: 'Vault chưa cấu hình ví nhận tiền rút.',
  PayoutWalletNotVerified: 'Ví nhận tiền rút chưa được xác minh trong sổ danh tính.',
  ExceedsWithdrawable: 'Số tiền rút vượt phần VNDB hiện được phép rút.',
  PriceMismatch: 'Thành tiền VNDB đã chốt không khớp số lượng WPT nhân giá hiện hành trên hợp đồng.',
  PermitValueMismatch: 'Giá trị permit phải bằng đúng số token của lệnh.',
  EnforcedPause: 'Hợp đồng khớp lệnh đang tạm dừng.',
};

function translateRevert(raw: string): string {
  if (/^\w+ = 0$/.test(raw)) return 'Số lượng phải lớn hơn 0.';
  const known = REVERT_MESSAGES[raw];
  if (known) return known;
  if (/^0x[0-9a-fA-F]{8}$/.test(raw)) {
    return (
      `Contract từ chối với mã lỗi ${raw} chưa giải mã được. ` +
      `Cách sửa: thêm mục error tương ứng vào packages/shared/src/abi.`
    );
  }
  return `Contract từ chối: ${raw}`;
}

const sendQueues = new Map<string, Promise<void>>();

const ERC20_INSUFFICIENT_ALLOWANCE = toFunctionSelector('ERC20InsufficientAllowance(address,uint256,uint256)');

function inSendQueue<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = sendQueues.get(key) ?? Promise.resolve();
  const run = previous.then(task);
  const done = run.then(
    () => undefined,
    () => undefined,
  );
  sendQueues.set(key, done);
  void done.then(() => {
    if (sendQueues.get(key) === done) sendQueues.delete(key);
  });
  return run;
}

const RPC_READ_BATCH_SIZE = 20;

const scopeAnchorCache = new Map<string, Promise<string>>();

export interface EvmLedgerOptions {
  eventStore?: IChainEventStore;
}

const PROJECT_TOKEN_MINTER_ROLE = keccak256(toBytes('MINTER_ROLE'));
const PROJECT_TOKEN_AGENT_ROLE = keccak256(toBytes('AGENT_ROLE'));

export function createEvmLedger(
  chain: ChainKey,
  signer: ISigner,
  options: EvmLedgerOptions = {},
): ILedgerPort {
  const rpcUrl = rpcUrlFor(chain);
  const viemChain = viemChainFor(chain);

  let publicClient: PublicClient | undefined;
  let walletClient: WalletClient | undefined;

  const reader = (): PublicClient => {
    publicClient ??= createPublicClient({
      chain: viemChain,
      transport: http(rpcUrl, { batch: { batchSize: RPC_READ_BATCH_SIZE } }),
    });
    return publicClient;
  };

  let logsClient: PublicClient | undefined;
  const logReader = (): PublicClient => {
    logsClient ??= createPublicClient({
      chain: viemChain,
      transport: http(logsRpcUrlFor(chain), { batch: { batchSize: RPC_READ_BATCH_SIZE } }),
    });
    return logsClient;
  };

  const addressOf = (contract: ContractName): Hex => {
    if (
      !findContractAddress(chain, 'IdentityRegistry') ||
      !findContractAddress(chain, 'ModularCompliance')
    ) {
      throw new LedgerError(
        chain,
        'configuration',
        'bộ hợp đồng chain này chưa triển khai bản ERC-3643 (SC-09), chạy lại triển khai theo runbook',
      );
    }
    return getContractAddress(chain, contract) as Hex;
  };

  const sc02Operations = new Set([
    'mint',
    'mintInitialSupply',
    'isInitialSupplyMinted',
    'spvWallet',
  ]);
  const sc02NewOperations = new Set([
    'mintInitialSupply',
    'isInitialSupplyMinted',
    'spvWallet',
  ]);

  const sc02Action = (raw: string): string => {
    switch (raw) {
      case 'InitialSupplyAlreadyMinted':
        return 'Đọc spvWallet() rồi dùng mint(...) đúng ví SPV nếu cần phát hành bổ sung.';
      case 'InitialSupplyNotMinted':
        return 'Lập và duyệt lệnh phát hành nguồn cung ban đầu bằng mintInitialSupply trước.';
      case 'MintTargetNotSpv':
        return 'Đọc spvWallet() và phát hành bổ sung đúng địa chỉ đó.';
      case 'IdentityNotVerified':
        return 'Hoàn tất KYC/whitelist cho ví SPV rồi thử lại.';
      case 'WalletFrozen':
        return 'Gỡ đóng băng ví SPV sau khi hoàn tất kiểm soát rồi thử lại.';
      case 'TokenPaused':
        return 'Bỏ tạm dừng ProjectToken rồi thử lại.';
      case 'ComplianceRejected':
        return 'Kiểm tra các module trong ModularCompliance rồi thử lại.';
      case 'AccessControlUnauthorizedAccount':
        return 'Cấp MINTER_ROLE cho ví vận hành trên ProjectToken rồi thử lại.';
      case 'ZeroAddress':
        return 'Nhập địa chỉ ví SPV hợp lệ, khác địa chỉ 0.';
      case 'ZeroAmount':
        return 'Nhập số lượng phát hành lớn hơn 0.';
      default:
        return 'Kiểm tra trạng thái phát hành, ví SPV, whitelist và vai MINTER_ROLE rồi thử lại.';
    }
  };

  const oldSc02Contract = (operation: string, error: BaseError): boolean => {
    if (!sc02NewOperations.has(operation)) return false;
    const zeroData = error.walk((item) => item instanceof ContractFunctionZeroDataError);
    if (zeroData instanceof ContractFunctionZeroDataError) return true;

    const reverted = error.walk((item) => item instanceof ContractFunctionRevertedError);
    if (!(reverted instanceof ContractFunctionRevertedError)) return false;
    return (
      (!reverted.reason && !reverted.data?.errorName && !reverted.signature) ||
      /without a reason/i.test(reverted.reason ?? '') ||
      /function selector was not recognized/i.test(reverted.reason ?? '')
    );
  };

  const writer = async (): Promise<{ client: WalletClient; account: Account }> => {
    const account = await signer.getAccount();
    walletClient ??= createWalletClient({ account, chain: viemChain, transport: http(rpcUrl) });
    return { client: walletClient, account };
  };

  const fail: (operation: string, error: unknown) => never = (operation, error) => {
    if (error instanceof BaseError) {
      if (oldSc02Contract(operation, error)) {
        throw new LedgerError(
          chain,
          operation,
          `ProjectToken (${addressOf('ProjectToken')}) là bản trước SC-02 nên không có ` +
            `${operation}(). Nguyên nhân: contract không trả dữ liệu cho hàm mới. ` +
            'Cách xử lý: triển khai lại bộ hợp đồng bằng deploy.js rồi nạp lại địa chỉ.',
          { cause: error },
        );
      }
      const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError);
      if (reverted instanceof ContractFunctionRevertedError) {
        const raw =
          reverted.reason ??
          reverted.data?.errorName ??
          reverted.signature ??
          reverted.shortMessage;
        const translated =
          raw === 'EnforcedPause' && operation === 'withdrawFromVault'
            ? 'Vault đang tạm dừng rút.'
            : (raw === 'ERC20InsufficientAllowance' || raw === ERC20_INSUFFICIENT_ALLOWANCE) &&
          (operation === 'executePurchase' || operation === 'executeSale')
            ? `Mức ủy quyền ${operation === 'executePurchase' ? 'VNDB' : 'WPT'} không đủ cho ` +
              `OrderSettlement (${addressOf('OrderSettlement')}): chữ ký ủy quyền đã hết hạn hoặc đã dùng ` +
              '(đặt lệnh lại để ký mới), hoặc lệnh không có chữ ký mà ví chưa approve đủ.'
            : translateRevert(raw);
        const message = sc02Operations.has(operation)
          ? `ProjectToken (${addressOf('ProjectToken')}) từ chối ${operation}. ` +
            `Nguyên nhân: ${translated} Cách xử lý: ${sc02Action(raw)}`
          : translated;
        throw new LedgerError(chain, operation, message, { cause: error, reverted: true });
      }
      throw new LedgerError(chain, operation, error.shortMessage, { cause: error });
    }
    throw new LedgerError(
      chain,
      operation,
      error instanceof Error ? error.message : 'Lỗi không xác định khi gọi chain.',
      { cause: error },
    );
  };

  const readOn = async <T>(
    operation: string,
    contract: ContractName,
    abi: Abi | readonly unknown[],
    functionName: string,
    args: readonly unknown[],
  ): Promise<T> => {
    try {
      return (await reader().readContract({
        address: addressOf(contract),
        abi: abi as Abi,
        functionName: functionName as never,
        args: args as never,
      })) as T;
    } catch (error) {
      return fail(operation, error);
    }
  };

  const read = async <T>(
    operation: string,
    functionName: string,
    args: readonly unknown[],
  ): Promise<T> => readOn<T>(operation, 'ProjectToken', projectTokenAbi, functionName, args);

  const writeOn = async (
    operation: string,
    contract: ContractName,
    abi: Abi | readonly unknown[],
    functionName: string,
    args: readonly unknown[],
    onError: (error: unknown) => Promise<void> = async () => {},
  ): Promise<TxResult> => {
    try {
      const { client, account } = await writer();
      const txHash = await inSendQueue(`${chain}:${account.address.toLowerCase()}`, async () => {
        const { request } = await reader().simulateContract({
          account,
          address: addressOf(contract),
          abi: abi as Abi,
          functionName: functionName as never,
          args: args as never,
        });
        return client.writeContract(request as never);
      });
      return { txHash, status: 'PENDING' };
    } catch (error) {
      await onError(error);
      return fail(operation, error);
    }
  };

  const write = (operation: string, functionName: string, args: readonly unknown[]) =>
    writeOn(operation, 'ProjectToken', projectTokenAbi, functionName, args);

  const assertSnapshotId: (operation: string, snapshotId: number) => void = (
    operation,
    snapshotId,
  ) => {
    if (!Number.isInteger(snapshotId) || snapshotId <= 0) {
      throw new LedgerError(
        chain,
        operation,
        `Mã snapshot phải là số nguyên dương, nhận được ${snapshotId}. ` +
          `Mã snapshot lấy từ kết quả takeSnapshot().`,
      );
    }
  };

  const assertDistributionId: (operation: string, distributionId: number) => void = (
    operation,
    distributionId,
  ) => {
    if (!Number.isSafeInteger(distributionId) || distributionId < 0) {
      throw new LedgerError(
        chain,
        operation,
        `Mã kỳ chia phải là số nguyên không âm, nhận được ${distributionId}. ` +
          'Mã lấy từ findDistribution(periodKey).',
      );
    }
  };

  const readPermitToken = <T>(
    operation: string,
    token: PermitToken,
    functionName: string,
    args: readonly unknown[],
  ): Promise<T> =>
    token === 'payment'
      ? readOn<T>(operation, 'VNDToken', vndTokenAbi, functionName, args)
      : readOn<T>(operation, 'ProjectToken', projectTokenAbi, functionName, args);

  const settlementCall = (
    side: 'buy' | 'sell',
    order: SettlementOrder,
  ): [functionName: string, args: readonly unknown[]] => {
    const args = [
      orderRefFromOrderId(order.orderId),
      normalizeEvmAddress(order.investor),
      order.wptAmount,
      order.vndAmount,
    ] as const;
    if (!order.permit) return [side, args];
    const { value, deadline, v, r, s } = order.permit;
    return [`${side}WithPermit`, [...args, { value, deadline, v, r, s }]];
  };

  const readDistributor = <T>(operation: string, functionName: string, args: readonly unknown[]) =>
    readOn<T>(operation, 'ProfitDistributor', profitDistributorAbi, functionName, args);

  const readDistribution = async (
    operation: string,
    distributionId: number,
  ): Promise<ChainDistribution> => {
    const [[snapshotId, amount, supplyAtSnapshot, claimed, , , claimDeadline, closed], latest] =
      await Promise.all([
        readDistributor<readonly [bigint, bigint, bigint, bigint, bigint, string, bigint, boolean]>(
          operation,
          'distributions',
          [BigInt(distributionId)],
        ),
        reader()
          .getBlock()
          .catch((error: unknown) => fail(operation, error)),
      ]);
    return {
      distributor: normalizeEvmAddress(addressOf('ProfitDistributor')),
      distributionId,
      snapshotId: Number(snapshotId),
      amount,
      claimed,
      totalSupplyAt: supplyAtSnapshot,
      claimDeadline: new Date(Number(claimDeadline) * 1000),
      expired: latest.timestamp >= claimDeadline,
      closed,
    };
  };

  const requireVault = (operation: string): string => {
    const vault = findContractAddress(chain, 'SpvPaymentVault');
    if (!vault) {
      throw new LedgerError(
        chain,
        operation,
        'Chain này chưa có vault thanh toán SPV trong address book; không áp dụng.',
      );
    }
    return normalizeEvmAddress(vault);
  };

  const writeVault = (operation: string, functionName: string, args: readonly unknown[]) => {
    requireVault(operation);
    return writeOn(operation, 'SpvPaymentVault', spvPaymentVaultAbi, functionName, args);
  };

  type WithdrawnLog = {
    args: { to?: string; amount?: bigint; operator?: string };
    transactionHash: Hex;
    blockNumber: bigint;
    logIndex: number;
  };

  const toVaultWithdrawal = (log: WithdrawnLog): VaultWithdrawal => ({
    to: normalizeEvmAddress(log.args.to ?? '0x0000000000000000000000000000000000000000'),
    amount: log.args.amount ?? 0n,
    operator: normalizeEvmAddress(log.args.operator ?? '0x0000000000000000000000000000000000000000'),
    txHash: log.transactionHash,
    blockNumber: log.blockNumber,
    logIndex: log.logIndex,
  });

  const eventSource = {
    async head() {
      return logReader().getBlockNumber({ cacheTime: 0 });
    },

    async scope(): Promise<IndexerScope> {
      const deployBlockNumber = addressBook[chain]?.deployBlock;
      if (deployBlockNumber === undefined) {
        throw new LedgerError(
          chain,
          'indexerScope',
          'Thiếu block triển khai trong address book; không thể dựng Indexer an toàn.',
        );
      }
      const deployBlock = BigInt(deployBlockNumber);
      const vault = normalizeEvmAddress(
        findContractAddress(chain, 'SpvPaymentVault') ?? '0x0000000000000000000000000000000000000000',
      );
      const token = normalizeEvmAddress(addressOf('ProjectToken'));
      const cacheKey = `${chain}:${deployBlock}:${rpcUrl}`;
      let anchor = scopeAnchorCache.get(cacheKey);
      if (!anchor) {
        anchor = reader().getBlock({ blockNumber: deployBlock }).then((block) => {
          if (!block.hash) throw new Error(`Block triển khai ${deployBlock} chưa có hash.`);
          return block.hash.toLowerCase();
        });
        scopeAnchorCache.set(cacheKey, anchor);
      }
      return { anchor: await anchor, vault, token, deployBlock };
    },

    async fetchLogs(fromBlock: bigint, toBlock: bigint): Promise<LiveIndexedEvent[]> {
      if (fromBlock > toBlock) return [];
      const scope = await this.scope();
      const addresses = [scope.vault, scope.token]
        .filter((address) => !/^0x0{40}$/i.test(address)) as Hex[];
      const chunk = BigInt(serverEnv().evmLogBlockChunk);
      const ranges: Array<[bigint, bigint]> = [];
      for (let start = fromBlock; start <= toBlock; start += chunk) {
        ranges.push([start, start + chunk - 1n < toBlock ? start + chunk - 1n : toBlock]);
      }
      const parts = await Promise.all(
        ranges.map(([from, to]) => logReader().getLogs({ address: addresses, fromBlock: from, toBlock: to })),
      );
      return decodeEvmLogs(parts.flat(), scope, chain);
    },

    async timestamps(blockNumbers: readonly bigint[]) {
      const unique = [...new Set(blockNumbers)];
      const blocks = await Promise.all(
        unique.map(async (blockNumber) => [blockNumber, (await reader().getBlock({ blockNumber })).timestamp] as const),
      );
      return new Map(blocks);
    },
  };

  const indexEnv = serverEnv();
  const eventIndex = createEventIndex({
    chain,
    store: options.eventStore ?? createMemoryChainEventStore(),
    source: eventSource,
    config: {
      confirmations: indexEnv.indexerConfirmations,
      segmentBlocks: indexEnv.indexerSegmentBlocks,
      maxBlocksPerSync: indexEnv.indexerMaxBlocksPerSync,
      leaseSeconds: indexEnv.indexerLeaseSeconds,
      walletLimit: MAX_TOKEN_WALLETS,
    },
  });

  const toPeriodClose = (event: Awaited<ReturnType<typeof eventIndex.readEvents>>[number]): VaultPeriodClose => ({
    periodRef: BigInt(String(event.args.periodRef ?? '0')),
    distributedPrev: BigInt(String(event.args.distributedPrev ?? '0')),
    rateBps: BigInt(String(event.args.rateBps ?? '0')),
    percentLocked: BigInt(String(event.args.percentLocked ?? '0')),
    operator: normalizeEvmAddress(String(event.args.operator ?? '0x0000000000000000000000000000000000000000')),
    txHash: event.txHash,
    blockNumber: event.blockNumber,
    timestamp: Number(event.blockTimestamp),
  });

  const pendingContract: (operation: string, needs: string) => never = (operation, needs) => {
    throw new LedgerNotImplementedError(
      chain,
      operation,
      `Chờ ${needs}. Hiện dùng chain "mock" để phát triển; xem docs/CHECKPOINT_BE01.md mục nợ.`,
    );
  };

  return {
    chain,

    async whitelist(wallet) {
      return writeOn(
        'whitelist',
        'IdentityRegistry',
        identityRegistryAbi,
        'registerIdentity',
        [normalizeEvmAddress(wallet), VIETNAM_COUNTRY_CODE],
      );
    },

    async isWhitelisted(wallet) {
      return readOn<boolean>(
        'isWhitelisted',
        'IdentityRegistry',
        identityRegistryAbi,
        'isVerified',
        [normalizeEvmAddress(wallet)],
      );
    },

    async freeze(wallet, frozen) {
      return write('freeze', 'setAddressFrozen', [normalizeEvmAddress(wallet), frozen]);
    },

    async isFrozen(wallet) {
      return read<boolean>('isFrozen', 'isFrozen', [normalizeEvmAddress(wallet)]);
    },

    async canTransfer(from, to, amount) {
      assertPositiveAmount(chain, 'canTransfer', amount);
      const sender = normalizeEvmAddress(from);
      const receiver = normalizeEvmAddress(to);

      const [
        paused,
        senderFrozen,
        receiverFrozen,
        senderKyc,
        receiverKyc,
        senderBalance,
        senderFrozenTokens,
        complianceAllowed,
      ] = await Promise.all([
          read<boolean>('canTransfer', 'paused', []),
          read<boolean>('canTransfer', 'isFrozen', [sender]),
          read<boolean>('canTransfer', 'isFrozen', [receiver]),
          readOn<boolean>(
            'canTransfer',
            'IdentityRegistry',
            identityRegistryAbi,
            'isVerified',
            [sender],
          ),
          readOn<boolean>(
            'canTransfer',
            'IdentityRegistry',
            identityRegistryAbi,
            'isVerified',
            [receiver],
          ),
          read<bigint>('canTransfer', 'balanceOf', [sender]),
          read<bigint>('canTransfer', 'getFrozenTokens', [sender]),
          readOn<boolean>(
            'canTransfer',
            'ModularCompliance',
            modularComplianceAbi,
            'canTransfer',
            [sender, receiver, amount],
          ),
        ]);

      const deny = (reason: string): TransferCheck => ({ allowed: false, reason });

      if (paused) return deny(REVERT_MESSAGES['token dang tam dung']);
      if (senderFrozen) return deny(`Bên gửi đang bị đóng băng: ${sender}`);
      if (receiverFrozen) return deny(`Bên nhận đang bị đóng băng: ${receiver}`);
      if (!senderKyc) return deny(`Bên gửi chưa KYC/whitelist: ${sender}`);
      if (!receiverKyc) return deny(`Bên nhận chưa KYC/whitelist: ${receiver}`);
      if (senderBalance < amount) {
        return deny(`Số dư WPT không đủ: cần ${amount}, ví ${sender} chỉ có ${senderBalance}.`);
      }
      const available = senderBalance - senderFrozenTokens;
      if (available < amount) {
        return deny(
          `Số WPT khả dụng không đủ: cần ${amount}, ví ${sender} chỉ dùng được ${available} ` +
            `do ${senderFrozenTokens} WPT đang bị đóng băng.`,
        );
      }
      if (!complianceAllowed) return deny('Bộ luật tuân thủ ERC-3643 từ chối giao dịch.');
      return { allowed: true };
    },

    async mint(to, amount) {
      assertPositiveAmount(chain, 'mint', amount);
      return write('mint', 'mint', [normalizeEvmAddress(to), amount]);
    },

    async burn(from, amount) {
      assertPositiveAmount(chain, 'burn', amount);
      return write('burn', 'burn', [normalizeEvmAddress(from), amount]);
    },

    async transfer(from, to, amount) {
      assertPositiveAmount(chain, 'transfer', amount);
      const sender = normalizeEvmAddress(from);
      const signerAddress = await signer.getAddress();

      if (!signerAddress || signerAddress.toLowerCase() !== sender.toLowerCase()) {
        throw new LedgerError(
          chain,
          'transfer',
          `transfer chỉ ký được cho chính ví của signer (${signerAddress ?? 'chưa có'}). ` +
            `Muốn chuyển hộ ví khác thì dùng forcedTransfer (cần AGENT_ROLE, có audit riêng).`,
        );
      }
      return write('transfer', 'transfer', [normalizeEvmAddress(to), amount]);
    },

    async forcedTransfer(from, to, amount) {
      assertPositiveAmount(chain, 'forcedTransfer', amount);
      return write('forcedTransfer', 'forcedTransfer', [
        normalizeEvmAddress(from),
        normalizeEvmAddress(to),
        amount,
      ]);
    },

    async mintInitialSupply(to, amount) {
      assertPositiveAmount(chain, 'mintInitialSupply', amount);
      return write('mintInitialSupply', 'mintInitialSupply', [normalizeEvmAddress(to), amount]);
    },

    async projectTokenRolesOf(account) {
      const address = normalizeEvmAddress(account);
      const [minter, agent] = await Promise.all([
        read<boolean>('projectTokenRolesOf', 'hasRole', [PROJECT_TOKEN_MINTER_ROLE, address]),
        read<boolean>('projectTokenRolesOf', 'hasRole', [PROJECT_TOKEN_AGENT_ROLE, address]),
      ]);
      return { minter, agent };
    },

    async prepareContractCall(operation, [wallet, amount], from) {
      assertPositiveAmount(chain, operation, amount);
      const args = [normalizeEvmAddress(wallet), amount] as const;
      const to = addressOf('ProjectToken');
      try {
        await reader().simulateContract({
          account: normalizeEvmAddress(from) as Hex,
          address: to,
          abi: projectTokenAbi as Abi,
          functionName: operation as never,
          args: args as never,
        });
      } catch (error) {
        return fail(operation, error);
      }
      const data = encodeFunctionData({
        abi: projectTokenAbi as Abi,
        functionName: operation as never,
        args: args as never,
      });
      return { to, data };
    },

    async transactionCallOf(txHash) {
      try {
        const tx = await reader().getTransaction({ hash: txHash as Hex });
        return { from: normalizeEvmAddress(tx.from), to: tx.to ? normalizeEvmAddress(tx.to) : null, input: tx.input };
      } catch (error) {
        if (error instanceof BaseError && error.walk((e) => e instanceof TransactionNotFoundError)) return null;
        return fail('transactionCallOf', error);
      }
    },

    async isInitialSupplyMinted() {
      return read<boolean>('isInitialSupplyMinted', 'initialSupplyMinted', []);
    },

    async spvWallet() {
      const wallet = await read<string>('spvWallet', 'spvWallet', []);
      return /^0x0{40}$/i.test(wallet) ? null : normalizeEvmAddress(wallet);
    },

    async quotePurchase(wptAmount) {
      assertPositiveAmount(chain, 'quotePurchase', wptAmount);
      const price = await readOn<bigint>('quotePurchase', 'OrderSettlement', orderSettlementAbi, 'price', []);
      return wptAmount * price;
    },

    async setPurchasePrice(pricePerWpt) {
      assertPositiveAmount(chain, 'setPurchasePrice', pricePerWpt);
      return writeOn('setPurchasePrice', 'OrderSettlement', orderSettlementAbi, 'setPrice', [pricePerWpt]);
    },

    async paymentBalanceOf(wallet) {
      return readOn<bigint>('paymentBalanceOf', 'VNDToken', vndTokenAbi, 'balanceOf', [
        normalizeEvmAddress(wallet),
      ]);
    },

    async paymentAllowanceOf(owner) {
      return readOn<bigint>('paymentAllowanceOf', 'VNDToken', vndTokenAbi, 'allowance', [
        normalizeEvmAddress(owner),
        addressOf('OrderSettlement'),
      ]);
    },

    async wptAllowanceOf(owner) {
      return read<bigint>('wptAllowanceOf', 'allowance', [
        normalizeEvmAddress(owner),
        addressOf('OrderSettlement'),
      ]);
    },

    async latestBlockTimestamp() {
      try {
        return (await reader().getBlock()).timestamp;
      } catch (error) {
        return fail('latestBlockTimestamp', error);
      }
    },

    async permitDomain(token) {
      const [fields, name, version, chainId, verifyingContract, salt, extensions] =
        await readPermitToken<
          readonly [Hex, string, string, bigint, Hex, Hex, readonly bigint[]]
        >('permitDomain', token, 'eip712Domain', []);
      return { fields, name, version, chainId, verifyingContract, salt, extensions };
    },

    async permitNonce(token, owner) {
      return readPermitToken<bigint>('permitNonce', token, 'nonces', [normalizeEvmAddress(owner)]);
    },

    async findOrderSettlement(orderId) {
      const orderRef = orderRefFromOrderId(orderId);
      const settled = await readOn<boolean>(
        'findOrderSettlement',
        'SpvPaymentVault',
        spvPaymentVaultAbi,
        'isOrderSettled',
        [orderRef],
      );
      if (!settled) return { status: 'NOT_SETTLED' as const };

      try {
        const [found] = await eventIndex.readEvents({
          contract: requireVault('findOrderSettlement'),
          eventNames: ['OrderSettled'],
          argEquals: { orderRef: orderRef.toLowerCase() },
        });
        if (found) return { status: 'SETTLED' as const, txHash: found.txHash, blockNumber: found.blockNumber };
        return { status: 'SETTLED_TX_UNKNOWN' as const };
      } catch (error) {
        return fail('findOrderSettlement', error);
      }
    },

    async mintPayment(to, amount) {
      assertPositiveAmount(chain, 'mintPayment', amount);
      return writeOn(
        'mintPayment',
        'VNDToken',
        vndTokenAbi,
        'mint',
        [normalizeEvmAddress(to), amount],
        async (error) => {
          const reverted =
            error instanceof BaseError
              ? error.walk((e) => e instanceof ContractFunctionRevertedError)
              : null;
          if (
            reverted instanceof ContractFunctionRevertedError &&
            reverted.data?.errorName === 'AccessControlUnauthorizedAccount'
          ) {
            throw new LedgerError(
              chain,
              'mintPayment',
              `Ví vận hành ${await signer.getAddress()} thiếu vai MINTER_ROLE trên hợp đồng VNDToken ` +
                `(${addressOf('VNDToken')}). Cấp bằng VNDToken.grantRole(MINTER_ROLE, <ví vận hành>) từ ví quản trị.`,
              { cause: error },
            );
          }
        },
      );
    },

    async executePurchase(order) {
      assertPositiveAmount(chain, 'executePurchase', order.wptAmount);
      return writeOn('executePurchase', 'OrderSettlement', orderSettlementAbi, ...settlementCall('buy', order));
    },

    async executeSale(order) {
      assertPositiveAmount(chain, 'executeSale', order.wptAmount);
      return writeOn('executeSale', 'OrderSettlement', orderSettlementAbi, ...settlementCall('sell', order));
    },

    async takeSnapshot(): Promise<SnapshotResult> {
      const tx = await write('takeSnapshot', 'snapshot', []);
      const receipt = await reader()
        .waitForTransactionReceipt({ hash: tx.txHash as Hex, timeout: receiptTimeoutFor(chain) })
        .catch((error: unknown) =>
          fail(
            'takeSnapshot',
            error instanceof Error
              ? new Error(
                  `Đã gửi giao dịch chốt quyền (${tx.txHash}) nhưng chưa lấy được biên nhận, ` +
                    `nên chưa biết mã snapshot. Tra lại tx này trước khi chốt lần nữa. ` +
                    `Nguyên nhân: ${error.message}`,
                )
              : error,
          ),
        );

      if (receipt.status !== 'success') {
        throw new LedgerError(
          chain,
          'takeSnapshot',
          `Giao dịch chốt quyền bị revert on-chain (${tx.txHash}).`,
        );
      }

      const events = parseEventLogs({
        abi: projectTokenAbi,
        logs: receipt.logs,
        eventName: 'Snapshot',
      });
      const id = events[0]?.args?.id;
      if (id === undefined) {
        throw new LedgerError(
          chain,
          'takeSnapshot',
          `Không tìm thấy event Snapshot trong biên nhận ${tx.txHash}. ` +
            `Kiểm tra ProjectToken đúng địa chỉ và ABI trong packages/shared còn khớp contract.`,
        );
      }

      return { tx: { txHash: tx.txHash, status: 'CONFIRMED' }, snapshotId: Number(id) };
    },

    async balanceOfAt(wallet, snapshotId) {
      assertSnapshotId('balanceOfAt', snapshotId);
      return read<bigint>('balanceOfAt', 'balanceOfAt', [
        normalizeEvmAddress(wallet),
        BigInt(snapshotId),
      ]);
    },

    async totalSupplyAt(snapshotId) {
      assertSnapshotId('totalSupplyAt', snapshotId);
      return read<bigint>('totalSupplyAt', 'totalSupplyAt', [BigInt(snapshotId)]);
    },

    async profitPoolBalance() {
      return readOn<bigint>('profitPoolBalance', 'VNDToken', vndTokenAbi, 'balanceOf', [
        addressOf('ProfitDistributor'),
      ]);
    },

    async unallocatedProfit() {
      return readDistributor<bigint>('unallocatedProfit', 'unallocatedBalance', []);
    },

    async reservedProfit() {
      return readDistributor<bigint>('reservedProfit', 'totalReserved', []);
    },

    async openDistribution(periodKey) {
      return writeOn(
        'openDistribution',
        'ProfitDistributor',
        profitDistributorAbi,
        'createDistributionFromPool',
        [periodKey],
      );
    },

    async findDistribution(periodKey) {
      const [exists, id] = await readDistributor<readonly [boolean, bigint]>(
        'findDistribution',
        'distributionIdOfPeriod',
        [periodKey],
      );
      return exists ? readDistribution('findDistribution', Number(id)) : null;
    },

    async distributionState(distributionId) {
      assertDistributionId('distributionState', distributionId);
      return readDistribution('distributionState', distributionId);
    },

    async distributeBatch(distributionId, wallets) {
      assertDistributionId('distributeBatch', distributionId);
      if (wallets.length === 0) {
        throw new LedgerError(
          chain,
          'distributeBatch',
          'Danh sách ví trống: tầng nghiệp vụ phải truyền vào ít nhất một ví.',
        );
      }
      return writeOn('distributeBatch', 'ProfitDistributor', profitDistributorAbi, 'distributeTo', [
        BigInt(distributionId),
        wallets.map((wallet) => normalizeEvmAddress(wallet)),
      ]);
    },

    async isDistributionPaid(distributionId, wallet) {
      assertDistributionId('isDistributionPaid', distributionId);
      return readDistributor<boolean>('isDistributionPaid', 'hasClaimed', [
        BigInt(distributionId),
        normalizeEvmAddress(wallet),
      ]);
    },

    async closeDistribution(distributionId) {
      assertDistributionId('closeDistribution', distributionId);
      return writeOn(
        'closeDistribution',
        'ProfitDistributor',
        profitDistributorAbi,
        'closeDistribution',
        [BigInt(distributionId)],
      );
    },

    async setSettlementMode(enabled) {
      return write('setSettlementMode', enabled ? 'pause' : 'unpause', []);
    },

    async isSettlementMode() {
      return read<boolean>('isSettlementMode', 'paused', []);
    },

    async setNavRate(rate) {
      assertPositiveAmount(chain, 'setNavRate', rate);
      return pendingContract('setNavRate', 'nợ kỹ thuật: bản tất toán đầy đủ sẽ quyết định giá NAV và chi trả trên chuỗi');
    },

    async navRate() {
      return pendingContract('navRate', 'nợ kỹ thuật: bản tất toán đầy đủ sẽ quyết định giá NAV và chi trả trên chuỗi');
    },

    async vaultStatus() {
      const vaultAddress = findContractAddress(chain, 'SpvPaymentVault');
      if (!vaultAddress) return null;
      const vault = normalizeEvmAddress(vaultAddress);
      const [
        wptBalance,
        vndbBalance,
        mode,
        fixedLockAmount,
        percentRateBps,
        pendingRate,
        hasPendingRate,
        netProceeds,
        lockedAmount,
        withdrawable,
        lastPeriodRef,
        lastDistributedPrev,
        percentLocked,
        payoutWallet,
        withdrawalsPaused,
      ] = await Promise.all([
        read<bigint>('vaultStatus', 'balanceOf', [vault]),
        readOn<bigint>('vaultStatus', 'VNDToken', vndTokenAbi, 'balanceOf', [vault]),
        readOn<number>('vaultStatus', 'SpvPaymentVault', spvPaymentVaultAbi, 'lockMode', []),
        readOn<bigint>('vaultStatus', 'SpvPaymentVault', spvPaymentVaultAbi, 'fixedLockAmount', []),
        readOn<bigint>('vaultStatus', 'SpvPaymentVault', spvPaymentVaultAbi, 'percentRateBps', []),
        readOn<bigint>('vaultStatus', 'SpvPaymentVault', spvPaymentVaultAbi, 'pendingPercentRateBps', []),
        readOn<boolean>('vaultStatus', 'SpvPaymentVault', spvPaymentVaultAbi, 'hasPendingRate', []),
        readOn<bigint>('vaultStatus', 'SpvPaymentVault', spvPaymentVaultAbi, 'netProceeds', []),
        readOn<bigint>('vaultStatus', 'SpvPaymentVault', spvPaymentVaultAbi, 'lockedAmount', []),
        readOn<bigint>('vaultStatus', 'SpvPaymentVault', spvPaymentVaultAbi, 'withdrawable', []),
        readOn<bigint>('vaultStatus', 'SpvPaymentVault', spvPaymentVaultAbi, 'lastPeriodRef', []),
        readOn<bigint>('vaultStatus', 'SpvPaymentVault', spvPaymentVaultAbi, 'lastDistributedPrev', []),
        readOn<bigint>('vaultStatus', 'SpvPaymentVault', spvPaymentVaultAbi, 'percentLocked', []),
        readOn<string>('vaultStatus', 'SpvPaymentVault', spvPaymentVaultAbi, 'payoutWallet', []),
        readOn<boolean>('vaultStatus', 'SpvPaymentVault', spvPaymentVaultAbi, 'paused', []),
      ]);
      const lockModes: VaultLockMode[] = ['UNSET', 'FIXED', 'PERCENT'];
      const lockMode = lockModes[Number(mode)];
      if (!lockMode) throw new LedgerError(chain, 'vaultStatus', `Chế độ khoá vault không hợp lệ: ${mode}.`);
      return {
        address: vault,
        wptBalance,
        vndbBalance,
        lockMode,
        fixedLockAmount,
        percentRateBps,
        pendingPercentRateBps: hasPendingRate ? pendingRate : null,
        netProceeds,
        lockedAmount,
        withdrawable,
        lastPeriodRef,
        lastDistributedPrev,
        percentLocked,
        payoutWallet: /^0x0{40}$/i.test(payoutWallet) ? null : normalizeEvmAddress(payoutWallet),
        withdrawalsPaused,
      };
    },

    async vaultPeriodCloses(limit) {
      const vaultAddress = findContractAddress(chain, 'SpvPaymentVault');
      if (!vaultAddress || limit <= 0) return [];
      try {
        const events = await eventIndex.readEvents(
          { contract: normalizeEvmAddress(vaultAddress), eventNames: ['PeriodClosed'] },
          true,
        );
        return events.reverse().slice(0, limit).map(toPeriodClose);
      } catch (error) {
        return fail('vaultPeriodCloses', error);
      }
    },

    async closeVaultPeriod(periodRef, distributedPrev) {
      if (!findContractAddress(chain, 'SpvPaymentVault')) {
        throw new LedgerError(
          chain,
          'closeVaultPeriod',
          'Chain này chưa có vault thanh toán SPV trong address book nên không có kỳ vault để chốt.',
        );
      }
      return writeOn('closeVaultPeriod', 'SpvPaymentVault', spvPaymentVaultAbi, 'closePeriod', [
        periodRef,
        distributedPrev,
      ]);
    },

    async findVaultPeriodClose(periodRef, hintTxHash) {
      const vaultAddress = findContractAddress(chain, 'SpvPaymentVault');
      if (!vaultAddress) return null;
      let found: VaultPeriodClose | undefined;
      try {
        const [event] = await eventIndex.readEvents(
          {
            contract: normalizeEvmAddress(vaultAddress),
            eventNames: ['PeriodClosed'],
            argEquals: { periodRef: periodRef.toString() },
          },
          true,
        );
        if (event) found = toPeriodClose(event);
      } catch (error) {
        return fail('findVaultPeriodClose', error);
      }
      if (!found && hintTxHash) {
        try {
          const receipt = await reader().getTransactionReceipt({ hash: hintTxHash as Hex });
          const events = parseEventLogs({
            abi: spvPaymentVaultAbi as Abi,
            logs: receipt.logs.filter((log) => log.address.toLowerCase() === vaultAddress.toLowerCase()),
            eventName: 'PeriodClosed',
          }) as unknown as Array<{
            args: { periodRef?: bigint; distributedPrev?: bigint; rateBps?: bigint; percentLocked?: bigint; operator?: string };
            transactionHash: Hex;
            blockNumber: bigint;
          }>;
          const event = events.find((log) => log.args.periodRef === periodRef);
          if (event) {
            found = {
              periodRef,
              distributedPrev: event.args.distributedPrev ?? 0n,
              rateBps: event.args.rateBps ?? 0n,
              percentLocked: event.args.percentLocked ?? 0n,
              operator: normalizeEvmAddress(event.args.operator ?? '0x0000000000000000000000000000000000000000'),
              txHash: event.transactionHash,
              blockNumber: event.blockNumber,
              timestamp: 0,
            };
          }
        } catch (error) {
          if (!(error instanceof TransactionReceiptNotFoundError)) return fail('findVaultPeriodClose', error);
        }
      }
      if (!found) return null;
      if (found.timestamp !== 0) return found;
      try {
        const block = await reader().getBlock({ blockNumber: found.blockNumber });
        return { ...found, timestamp: Number(block.timestamp) };
      } catch (error) {
        return fail('findVaultPeriodClose', error);
      }
    },

    async setVaultPercentRate(bps) {
      return writeVault('setVaultPercentRate', 'setPercentRate', [bps]);
    },

    async setVaultFixedLock(amount) {
      return writeVault('setVaultFixedLock', 'setFixedLock', [amount]);
    },

    async setVaultLockMode(mode) {
      const value = ({ FIXED: 1, PERCENT: 2 } as const)[mode];
      if (value === undefined) {
        throw new LedgerError(chain, 'setVaultLockMode', 'Không thể đặt chế độ khoá về Chưa cấu hình.');
      }
      return writeVault('setVaultLockMode', 'setLockMode', [value]);
    },

    async setVaultPayoutWallet(wallet) {
      return writeVault('setVaultPayoutWallet', 'setPayoutWallet', [normalizeEvmAddress(wallet)]);
    },

    async withdrawFromVault(amount) {
      return writeVault('withdrawFromVault', 'withdraw', [amount]);
    },

    async findVaultWithdrawals({ fromBlock, to, amount }) {
      const vault = requireVault('findVaultWithdrawals');
      try {
        const events = await eventIndex.readEvents({
          contract: vault,
          eventNames: ['Withdrawn'],
          fromBlock,
          ...(to === undefined ? {} : { argEquals: { to: normalizeEvmAddress(to) } }),
        });
        return events
          .map((event): VaultWithdrawal => ({
            to: normalizeEvmAddress(String(event.args.to ?? '0x0000000000000000000000000000000000000000')),
            amount: BigInt(String(event.args.amount ?? '0')),
            operator: normalizeEvmAddress(String(event.args.operator ?? '0x0000000000000000000000000000000000000000')),
            txHash: event.txHash,
            blockNumber: event.blockNumber,
            logIndex: event.logIndex,
          }))
          .filter((event) => amount === undefined || event.amount === amount)
          .sort((a, b) => Number(a.blockNumber - b.blockNumber) || a.logIndex - b.logIndex);
      } catch (error) {
        return fail('findVaultWithdrawals', error);
      }
    },

    async vaultWithdrawalReceipt(txHash) {
      const vault = requireVault('vaultWithdrawalReceipt');
      try {
        const receipt = await reader().getTransactionReceipt({ hash: txHash as Hex });
        const logs = receipt.logs.filter((log) => log.address.toLowerCase() === vault.toLowerCase());
        const events = parseEventLogs({ abi: spvPaymentVaultAbi, logs, eventName: 'Withdrawn' }) as unknown as WithdrawnLog[];
        return {
          txHash,
          status: receipt.status === 'success' ? ('CONFIRMED' as const) : ('FAILED' as const),
          withdrawals: events.map(toVaultWithdrawal),
        };
      } catch (error) {
        if (error instanceof BaseError && error.walk((e) => e instanceof TransactionReceiptNotFoundError)) {
          return null;
        }
        return fail('vaultWithdrawalReceipt', error);
      }
    },

    async hasPendingSignerTx() {
      try {
        const address = await signer.getAddress();
        if (!address) return false;
        const [pending, latest] = await Promise.all([
          reader().getTransactionCount({ address, blockTag: 'pending' }),
          reader().getTransactionCount({ address, blockTag: 'latest' }),
        ]);
        return pending > latest;
      } catch (error) {
        return fail('hasPendingSignerTx', error);
      }
    },

    async txReceiptStatus(txHash) {
      const hash = txHash as Hex;
      try {
        const receipt = await reader().getTransactionReceipt({ hash });
        return receipt.status === 'success' ? 'CONFIRMED' : 'FAILED';
      } catch (error) {
        if (!(error instanceof BaseError && error.walk((e) => e instanceof TransactionReceiptNotFoundError))) {
          return fail('txReceiptStatus', error);
        }
      }
      try {
        await reader().getTransaction({ hash });
        return 'PENDING';
      } catch (error) {
        if (error instanceof BaseError && error.walk((e) => e instanceof TransactionNotFoundError)) return 'UNKNOWN';
        return fail('txReceiptStatus', error);
      }
    },

    async paymentTxSender(txHash) {
      try {
        const tx = await reader().getTransaction({ hash: txHash as Hex });
        return normalizeEvmAddress(tx.from);
      } catch (error) {
        if (error instanceof BaseError && error.walk((e) => e instanceof TransactionNotFoundError)) return null;
        return fail('paymentTxSender', error);
      }
    },

    async paymentTransferReceipt(txHash) {
      const hash = txHash as Hex;
      const token = addressOf('VNDToken').toLowerCase();
      let sent: { from: string; input: Hex };
      try {
        const tx = await reader().getTransaction({ hash });
        sent = { from: normalizeEvmAddress(tx.from), input: tx.input };
      } catch (error) {
        if (error instanceof BaseError && error.walk((e) => e instanceof TransactionNotFoundError)) {
          return { status: 'UNKNOWN' as const, txFrom: null, input: null, transfers: [] };
        }
        return fail('paymentTransferReceipt', error);
      }
      try {
        const receipt = await reader().getTransactionReceipt({ hash });
        const logs = receipt.logs.filter((log) => log.address.toLowerCase() === token);
        const transfers = parseEventLogs({ abi: vndTokenAbi, logs, eventName: 'Transfer' }).map((event) => ({
          from: normalizeEvmAddress(event.args.from),
          to: normalizeEvmAddress(event.args.to),
          value: event.args.value,
        }));
        return {
          status: receipt.status === 'success' ? ('CONFIRMED' as const) : ('FAILED' as const),
          txFrom: sent.from,
          input: sent.input,
          transfers,
        };
      } catch (error) {
        if (error instanceof BaseError && error.walk((e) => e instanceof TransactionReceiptNotFoundError)) {
          return { status: 'PENDING' as const, txFrom: sent.from, input: sent.input, transfers: [] };
        }
        return fail('paymentTransferReceipt', error);
      }
    },

    async findPaymentTransferByTag({ from, to, value, tag, fromBlock }) {
      const token = addressOf('VNDToken');
      const sender = normalizeEvmAddress(from);
      const receiver = normalizeEvmAddress(to);
      try {
        const latest = await reader().getBlockNumber();
        if (fromBlock > latest) return null;
        const chunk = BigInt(serverEnv().evmLogBlockChunk);
        const ranges: Array<[bigint, bigint]> = [];
        for (let start = fromBlock; start <= latest; start += chunk) {
          ranges.push([start, start + chunk - 1n < latest ? start + chunk - 1n : latest]);
        }
        const transferEvent = getAbiItem({ abi: vndTokenAbi, name: 'Transfer' });
        const parts = await Promise.all(
          ranges.map(([start, end]) =>
            logReader().getLogs({
              address: token,
              event: transferEvent,
              args: { from: sender as Hex, to: receiver as Hex },
              fromBlock: start,
              toBlock: end,
            }),
          ),
        );
        const candidates = parts
          .flat()
          .filter((log) => log.args.value === value && log.transactionHash !== null && log.blockNumber !== null)
          .sort((a, b) =>
            a.blockNumber! < b.blockNumber! ? -1 : a.blockNumber! > b.blockNumber! ? 1 : (a.logIndex ?? 0) - (b.logIndex ?? 0),
          );
        const checked = new Set<string>();
        for (const log of candidates) {
          const hash = log.transactionHash!;
          if (checked.has(hash)) continue;
          checked.add(hash);
          const tx = await reader().getTransaction({ hash });
          if (tx.from.toLowerCase() === sender.toLowerCase() && inputCarriesTag(tx.input, tag)) {
            return { txHash: hash, blockNumber: log.blockNumber! };
          }
        }
        return null;
      } catch (error) {
        return fail('findPaymentTransferByTag', error);
      }
    },

    async vaultConfigEvents(filter = {}) {
      const vaultAddress = findContractAddress(chain, 'SpvPaymentVault');
      if (!vaultAddress) return [];
      try {
        const logs = await eventIndex.readEvents(
          {
            contract: normalizeEvmAddress(vaultAddress),
            eventNames: ['LockModeChanged', 'FixedLockSet', 'PercentRateSet', 'PayoutWalletSet'],
            fromBlock: filter.fromBlock,
          },
          true,
        );
        const modes: VaultLockMode[] = ['UNSET', 'FIXED', 'PERCENT'];
        const events = logs.flatMap((log): VaultConfigEvent[] => {
          const base = {
            txHash: log.txHash,
            blockNumber: log.blockNumber,
            logIndex: log.logIndex,
            timestamp: Number(log.blockTimestamp),
          };
          switch (log.eventName) {
            case 'LockModeChanged':
              return [{ ...base, param: 'LOCK_MODE', value: modes[Number(log.args.mode)] ?? String(log.args.mode) }];
            case 'FixedLockSet':
              return [{ ...base, param: 'FIXED_LOCK', value: String(log.args.amount ?? 0n) }];
            case 'PercentRateSet':
              return [{ ...base, param: log.args.pending ? 'PENDING_PERCENT_RATE' : 'PERCENT_RATE', value: String(log.args.bps ?? 0n) }];
            case 'PayoutWalletSet':
              return [{ ...base, param: 'PAYOUT_WALLET', value: normalizeEvmAddress(String(log.args.wallet ?? '0x0000000000000000000000000000000000000000')) }];
            default:
              return [];
          }
        });
        events.sort((a, b) => Number(a.blockNumber - b.blockNumber) || a.logIndex - b.logIndex);
        return events;
      } catch (error) {
        return fail('vaultConfigEvents', error);
      }
    },

    async balanceOf(wallet) {
      return read<bigint>('balanceOf', 'balanceOf', [normalizeEvmAddress(wallet)]);
    },

    async listTokenWallets() {
      try {
        return await eventIndex.listTokenWallets();
      } catch (error) {
        return fail('listTokenWallets', error);
      }
    },

    async tokenInfo(): Promise<TokenInfo> {
      const [name, symbol, decimals, totalSupply] = await Promise.all([
        read<string>('tokenInfo', 'name', []),
        read<string>('tokenInfo', 'symbol', []),
        read<number>('tokenInfo', 'decimals', []),
        read<bigint>('tokenInfo', 'totalSupply', []),
      ]);
      return { name, symbol, decimals: Number(decimals), totalSupply };
    },

    async waitReceipt(txHash, timeoutMs = receiptTimeoutFor(chain)) {
      try {
        const receipt = await reader().waitForTransactionReceipt({
          hash: txHash as Hex,
          timeout: timeoutMs,
        });
        return receipt.status === 'success'
          ? { txHash, status: 'CONFIRMED' }
          : { txHash, status: 'FAILED', reason: 'Giao dịch bị revert on-chain.' };
      } catch (error) {
        return {
          txHash,
          status: 'PENDING',
          reason: `Chưa có receipt sau ${timeoutMs}ms: ${
            error instanceof BaseError ? error.shortMessage : String(error)
          }`,
        };
      }
    },

    async isTransactionKnown(txHash) {
      try {
        await reader().getTransaction({ hash: txHash as Hex });
        return true;
      } catch (error) {
        const message = error instanceof BaseError ? error.shortMessage : String(error);
        if (/not found|could not be found/i.test(message)) return false;
        return fail('isTransactionKnown', error);
      }
    },

    async latestBlockNumber() {
      try {
        return await reader().getBlockNumber({ cacheTime: 0 });
      } catch (error) {
        return fail('latestBlockNumber', error);
      }
    },
  };
}
