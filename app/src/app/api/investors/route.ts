import { onboardInvestor } from '@/lib/bank/mint.service';
import { httpStatusFor } from '@/lib/bank/result';

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const result = await onboardInvestor(body);

  return Response.json(result, {
    status: result.ok ? 200 : httpStatusFor[result.code],
  });
}
