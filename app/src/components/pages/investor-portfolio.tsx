import { AssetSummary } from '@/components/investor/asset-summary';
import { IssuanceStatusBox } from '@/components/investor/issuance-status-box';
import { TokenListBox } from '@/components/investor/token-list-box';
import { TransactionHistoryBox } from '@/components/investor/transaction-history-box';
import { TokenScopeSelect } from '@/components/token/token-scope-select';

export function InvestorPortfolioPage() {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Tổng quan nhà đầu tư</h1>
        <TokenScopeSelect id="token-scope" className="w-full sm:w-72" />
      </header>

      <div className="grid gap-6 min-[1100px]:grid-cols-12">
        <div className="grid min-[1100px]:col-span-7">
          <AssetSummary />
        </div>
        <div className="grid min-[1100px]:col-span-5">
          <IssuanceStatusBox />
        </div>
        <div className="grid min-[1100px]:col-span-7">
          <TransactionHistoryBox />
        </div>
        <div className="grid min-[1100px]:col-span-5">
          <TokenListBox />
        </div>
      </div>
    </div>
  );
}
