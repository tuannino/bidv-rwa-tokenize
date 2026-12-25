import 'server-only';

import { z } from 'zod';
import type { ChainKey } from '@bidv/shared';
import { getLedger } from '@/lib/ledger';
import { getProjectStore, getSettlementStore, getStore } from '@/lib/store';
import { readEffectiveIssuePrice } from './issue-price';
import { authorize, toResult } from './authorize';
import { assertSessionWallet } from './wallet-owner';
import { wptToVnd } from './issuance';
import { err, ok, type Result } from './result';
import { chainSchema, walletSchema } from './schemas';
import { readOrNull } from './read-or-null';
import type { TxnView } from './mint.service';
import { daysBetween, todayVn } from './recall-phase';
import { burnedAmountFromTxn, readRecallPhase } from './recall.service';

const portfolioQuerySchema = z.object({
  chain: chainSchema,
  wallet: walletSchema,
});

const walletTxnQuerySchema = portfolioQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(200).default(20),
});

export interface PortfolioView {
  wallet: string;
  chain: ChainKey;
  balance: string;
  valueVnd: string;
  issuePriceVnd: string;
  whitelisted: boolean;
  frozen: boolean;
  token: {
    name: string;
    symbol: string;
    decimals: number;
    totalSupply: string;
  };
  recall: null | {
    maturityDate: string;
    recallFrom: string;
    daysLeft: number;
    phase: 'NOTICE' | 'FROZEN' | 'CLOSED';
    amount: string;
  };
  paymentBalance: string | null;
}

export async function getPortfolio(input: unknown): Promise<Result<PortfolioView>> {
  const parsed = portfolioQuerySchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, wallet } = parsed.data;

  try {
    const role = await authorize('portfolio:read', wallet, chain);
    await assertSessionWallet({ role, chain, wallet, audit: { action: 'portfolio:read' } });

    const ledger = getLedger(chain);
    const [balance, whitelisted, frozen, info, issuePriceVnd, recallPhase, paymentBalance] = await Promise.all([
      ledger.balanceOf(wallet),
      ledger.isWhitelisted(wallet),
      ledger.isFrozen(wallet),
      ledger.tokenInfo(),
      readEffectiveIssuePrice(chain),
      readRecallPhase(chain),
      readOrNull('portfolio', 'paymentBalanceOf', () => ledger.paymentBalanceOf(wallet)),
    ]);

    const balanceString = balance.toString();

    let recall: PortfolioView['recall'] = null;
    if (['NOTICE', 'FROZEN', 'CLOSED'].includes(recallPhase.kind) && recallPhase.maturityDate && recallPhase.recallFrom) {
      const settlement = getSettlementStore();
      const round = await settlement.findActiveRound(chain) ?? await settlement.latestRecallRound(chain);
      const recallCase = round ? (await settlement.listRoundCases({ roundId: round.id })).find((item) => item.holderWallet.toLowerCase() === wallet.toLowerCase()) : undefined;
      const burnedAmount = recallCase ? await burnedAmountFromTxn(chain, recallCase) : null;
      recall = {
        maturityDate: recallPhase.maturityDate,
        recallFrom: recallPhase.recallFrom,
        daysLeft: daysBetween(todayVn(), recallPhase.recallFrom),
        phase: recallPhase.kind as 'NOTICE' | 'FROZEN' | 'CLOSED',
        amount: burnedAmount ?? balanceString,
      };
    }

    return ok({
      wallet,
      chain,
      balance: balanceString,
      valueVnd: wptToVnd(balanceString, issuePriceVnd),
      issuePriceVnd: issuePriceVnd.toString(),
      whitelisted,
      frozen,
      token: {
        name: info.name,
        symbol: info.symbol,
        decimals: info.decimals,
        totalSupply: info.totalSupply.toString(),
      },
      recall,
      paymentBalance: paymentBalance === null ? null : paymentBalance.toString(),
    });
  } catch (error) {
    return toResult(error);
  }
}

export async function getWalletTransactions(input: unknown): Promise<Result<TxnView[]>> {
  const parsed = walletTxnQuerySchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION', 'Dữ liệu không hợp lệ.', parsed.error.flatten().fieldErrors);
  }
  const { chain, wallet, limit } = parsed.data;

  try {
    const role = await authorize('portfolio:read', wallet, chain);
    await assertSessionWallet({ role, chain, wallet, audit: { action: 'portfolio:read' } });

    const rows = await getStore().listTxns({ chain, wallet, limit });

    return ok(
      rows.map((row) => ({
        id: row.id,
        chain: row.chain,
        operation: row.operation,
        txHash: row.txHash,
        status: row.status,
        fromWallet: row.fromWallet,
        toWallet: row.toWallet,
        amount: row.amount,
        reason: row.reason,
        actorRole: row.actorRole,
        createdAt: row.createdAt,
      })),
    );
  } catch (error) {
    return toResult(error);
  }
}

export interface TokenSummary {
  name: string;
  symbol: string;
  decimals: number;
  totalSupply: string;
  chain: ChainKey;
  issuePriceVnd: string;
  projectName: string | null;
}

export async function getTokenSummary(chain: unknown): Promise<Result<TokenSummary>> {
  const parsed = chainSchema.safeParse(chain);
  if (!parsed.success) {
    return err('VALIDATION', 'Chain không hợp lệ.');
  }

  try {
    await authorize('portfolio:read', null, parsed.data);
    const chain = parsed.data;
    const [info, issuePriceVnd] = await Promise.all([getLedger(chain).tokenInfo(), readEffectiveIssuePrice(chain)]);
    const project = await readOrNull('portfolio', 'findProject', () => getProjectStore().findProject({ tokenSymbol: info.symbol, chain }));

    return ok({
      name: info.name,
      symbol: info.symbol,
      decimals: info.decimals,
      totalSupply: info.totalSupply.toString(),
      chain: parsed.data,
      issuePriceVnd: issuePriceVnd.toString(),
      projectName: project?.name ?? null,
    });
  } catch (error) {
    return toResult(error);
  }
}
