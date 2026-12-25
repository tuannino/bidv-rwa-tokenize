import { runDistributionCycle } from '@/lib/bank/distribution-trigger.service';
import { expireStaleOrders } from '@/lib/bank/purchase.service';
import { httpStatusFor } from '@/lib/bank/result';
import { keeperSecretMatches, serverEnv } from '@/lib/config/env';

const JOBS = ['distribution', 'expire-orders'] as const;
type Job = (typeof JOBS)[number];

const isJob = (value: unknown): value is Job => JOBS.includes(value as Job);

function bearerToken(request: Request): string | null {
  const header = request.headers.get('authorization');
  if (!header) return null;

  const [scheme, ...rest] = header.trim().split(/\s+/);
  if (scheme.toLowerCase() !== 'bearer' || rest.length !== 1) return null;
  return rest[0];
}

export async function POST(request: Request) {
  if (!keeperSecretMatches(bearerToken(request))) {
    return Response.json(
      {
        ok: false,
        code: 'FORBIDDEN',
        error:
          'Điểm vào tiến trình định kỳ cần khoá bí mật ở header `Authorization: Bearer <khoá>`.',
      },
      { status: 401 },
    );
  }

  const body: unknown = await request.json().catch(() => null);
  const fields = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};

  const job = fields.job ?? 'distribution';
  if (!isJob(job)) {
    return Response.json(
      {
        ok: false,
        code: 'VALIDATION',
        error: `Công việc "${String(job)}" không có. Chọn một trong: ${JOBS.join(', ')}.`,
      },
      { status: httpStatusFor.VALIDATION },
    );
  }

  const result =
    job === 'expire-orders'
      ? await expireStaleOrders(fields)
      : await runDistributionCycle({
          ...fields,
          chain: fields.chain ?? serverEnv().defaultChain,
        });

  return Response.json(result, {
    status: result.ok ? 200 : httpStatusFor[result.code],
  });
}
