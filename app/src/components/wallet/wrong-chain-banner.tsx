'use client';

import { Loader2, TriangleAlert } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export interface WrongChainBannerProps {
  currentLabel: string;
  expectedLabel: string;
  onSwitch: () => void;
  switching?: boolean;
  error?: string | null;
  children?: React.ReactNode;
}

export function WrongChainBanner({
  currentLabel,
  expectedLabel,
  onSwitch,
  switching = false,
  error = null,
  children,
}: WrongChainBannerProps) {
  return (
    <Alert
      tone="bad"
      role="alert"
      icon={<TriangleAlert className="mt-px size-[18px] shrink-0" aria-hidden="true" />}
    >
      <div className="space-y-3">
        <div className="space-y-1">
          <p className="font-semibold">Ví đang ở mạng khác</p>
          <p>
            Ví đang ở <span className="font-semibold">{currentLabel}</span>, còn phần
            này làm việc trên <span className="font-semibold">{expectedLabel}</span>.
            Hai bên phải cùng một mạng mới thực hiện được giao dịch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={onSwitch} disabled={switching} size="sm">
            {switching && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            {switching ? 'Đang chờ ví…' : `Chuyển ví sang ${expectedLabel}`}
          </Button>
          {children}
        </div>

        {error && (
          <p className="text-xs text-bad-ink" role="status">
            {error}
          </p>
        )}
      </div>
    </Alert>
  );
}
