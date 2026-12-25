import { cn } from '@/lib/utils';

export function OnChainBadge({ className }: { className?: string }) {
  return (
    <span
      title="Đọc trực tiếp từ chuỗi qua ILedgerPort"
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-primary',
        className,
      )}
    >
      on-chain
    </span>
  );
}
