'use client';

import { ConnectButton } from '@rainbow-me/rainbowkit';
import { Info, Link2, ShieldCheck, TriangleAlert, Wallet } from 'lucide-react';
import { CHAINS, type ChainKey } from '@bidv/shared';
import { NoWalletGuide } from '@/components/wallet/no-wallet-guide';
import { WalletStatusCard } from '@/components/wallet/wallet-status-card';
import { WrongChainBanner } from '@/components/wallet/wrong-chain-banner';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardTitleIcon } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useSelectedChain } from '@/lib/chains/use-selected-chain';
import { usePublicConfig } from '@/lib/config/config-context';
import { useWalletStatus } from '@/lib/hooks/use-wallet-status';
import { chainIdLabel } from '@/lib/wallet/wallet-status';

export function WalletConnectPage() {
  const { status, switchToExpected, switching, switchError, disconnect } = useWalletStatus();

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Ví của tôi</h1>
      </header>

      {renderStatus()}

      <WalletScopeNote />
    </div>
  );

  function renderStatus() {
    switch (status.kind) {
      case 'loading':
        return <WalletSkeleton />;

      case 'mock':
        return <MockNotice />;

      case 'unsupported-chain':
        return <UnsupportedChainNotice chainLabel={status.appChain} />;

      case 'no-provider':
        return <NoWalletGuide />;

      case 'disconnected':
        return <DisconnectedCard />;

      case 'wrong-chain':
        return (
          <WrongChainBanner
            currentLabel={chainIdLabel(status.current)}
            expectedLabel={status.expectedLabel}
            onSwitch={() => void switchToExpected()}
            switching={switching}
            error={switchError}
          />
        );

      case 'chain-mismatch':
        return (
          <WrongChainBanner
            currentLabel={status.walletChain}
            expectedLabel={status.appChain}
            onSwitch={() => void switchToExpected()}
            switching={switching}
            error={switchError}
          >
            <UseWalletChainButton walletChainKey={status.walletChainKey} />
          </WrongChainBanner>
        );

      case 'ready':
        return (
          <WalletStatusCard
            address={status.address}
            chainKey={status.chainKey}
            onDisconnect={disconnect}
          />
        );
    }
  }
}

function WalletSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-6 min-[1100px]:grid-cols-12">
      <Card className="min-[1100px]:col-span-7">
        <CardHeader>
          <Skeleton className="h-5 w-40" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-9 w-64 max-w-full" />
          <Skeleton className="h-8 w-48 max-w-full" />
          <Skeleton className="h-4 w-72 max-w-full" />
          <span className="sr-only">Đang kiểm tra trạng thái ví…</span>
        </CardContent>
      </Card>
      <Skeleton className="h-36 rounded-[22px] min-[1100px]:col-span-5" />
    </div>
  );
}

function MockNotice() {
  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2} className="flex items-center gap-2.5 text-base">
          <CardTitleIcon>
            <Info />
          </CardTitleIcon>
          Đang ở chế độ mô phỏng
        </CardTitle>
        <CardDescription>
          Mạng đang chọn là <span className="font-medium text-foreground">{CHAINS.mock.label}</span>.
          Chế độ này chạy hoàn toàn trong bộ nhớ của máy chủ, nên không cần ví thật và không cần
          tiền thật.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm text-muted-foreground">
        <p>
          Mua WPT, nhận lợi nhuận và tất toán đều thực hiện được ngay ở chế độ này, kết quả là
          số liệu mô phỏng, không ghi lên chuỗi nào.
        </p>
        <p className="flex items-start gap-1.5">
          <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Muốn dùng ví thật thì đổi mạng ở ô <span className="font-medium">Chain</span> trên thanh
          phía trên, chọn {CHAINS['hardhat-local'].label} hoặc {CHAINS.evm.label}.
        </p>
      </CardContent>
    </Card>
  );
}

export function UnsupportedChainNotice({ chainLabel }: { chainLabel: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2} className="flex items-center gap-2.5 text-base">
          <CardTitleIcon>
            <TriangleAlert />
          </CardTitleIcon>
          Chưa hỗ trợ ví cho mạng này
        </CardTitle>
        <CardDescription>
          Mạng đang chọn là <span className="font-medium text-foreground">{chainLabel}</span>. Ví
          trình duyệt hiện tại chỉ làm việc được với các mạng họ EVM.
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Đổi mạng ở ô <span className="font-medium">Chain</span> trên thanh phía trên sang{' '}
        {CHAINS['hardhat-local'].label}, {CHAINS.evm.label} hoặc {CHAINS.mock.label} để tiếp tục.
      </CardContent>
    </Card>
  );
}

function DisconnectedCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2} className="flex items-center gap-2.5 text-base">
          <CardTitleIcon>
            <Wallet />
          </CardTitleIcon>
          Chưa kết nối ví
        </CardTitle>
        <CardDescription>
          Kết nối ví để hệ thống biết địa chỉ nào đang xem, từ đó hiện đúng số WPT của bạn.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>Bước này chỉ đọc địa chỉ ví, không lấy được tiền và không ký gì.</li>
          <li>Mỗi giao dịch sau này đều phải bạn tự xác nhận trong ví.</li>
          <li>Ngắt kết nối được bất cứ lúc nào.</li>
        </ul>

        <ConnectButton.Custom>
          {({ openConnectModal, connectModalOpen }) => (
            <Button onClick={openConnectModal} disabled={connectModalOpen}>
              <Wallet className="h-4 w-4" aria-hidden="true" />
              Kết nối ví
            </Button>
          )}
        </ConnectButton.Custom>
      </CardContent>
    </Card>
  );
}

function UseWalletChainButton({ walletChainKey }: { walletChainKey: ChainKey }) {
  const config = usePublicConfig();
  const { setChain } = useSelectedChain();

  const option = config.chains.find((candidate) => candidate.key === walletChainKey);
  if (!option?.selectable) return null;

  return (
    <Button onClick={() => setChain(walletChainKey)} variant="outline" size="sm">
      Hoặc xem trang theo {option.label}
    </Button>
  );
}

function WalletScopeNote() {
  return (
    <Alert tone="info" icon={<ShieldCheck className="mt-px size-[18px] shrink-0" aria-hidden="true" />}>
      Ví ở trang này chỉ dùng cho thao tác của nhà đầu tư. Các thao tác đặc quyền của ngân hàng
      (phát hành, đóng băng, thu hồi) ký bằng khóa phía máy chủ, không đi qua ví trình duyệt. Kết
      nối ví cũng chưa phải đăng nhập, vai trò hiện tại vẫn lấy từ phiên demo.
    </Alert>
  );
}
