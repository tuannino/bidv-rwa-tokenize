import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import type { PreviewState } from './gates';

export function RequestCheckBlock({ preview }: { preview: PreviewState }) {
  return (
    <section
      aria-label="Khối kiểm tra trước khi lập"
      className="space-y-2.5 rounded-[18px] bg-muted/60 p-4"
    >
      <h3 className="text-sm font-semibold">Kiểm tra trước khi lập</h3>
      {preview.kind === 'idle' && (
        <p className="text-sm text-muted-foreground">
          Hệ thống kiểm tra điều kiện ngay khi đủ dữ liệu.
        </p>
      )}
      {preview.kind === 'loading' && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Đang kiểm tra điều kiện…
        </p>
      )}
      {preview.kind === 'invalid' && <p className="text-sm text-destructive">{preview.message}</p>}
      {preview.kind === 'checked' && (
        <ul className="divide-y divide-border/60">
          {preview.checks.map((check) => (
            <li
              key={check.key}
              data-check={check.key}
              data-passed={check.passed}
              className="flex items-start gap-2.5 py-2 text-sm first:pt-0 last:pb-0"
            >
              {check.passed ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok-ink" aria-label="đạt" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-bad-ink" aria-label="trượt" />
              )}
              <span>
                <span className="font-medium">{check.label}</span>
                <span className={check.passed ? 'text-muted-foreground' : 'text-bad-ink'}>
                  {' '}
                  {check.passed ? 'Đạt' : 'Không đạt'}: {check.detail}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
