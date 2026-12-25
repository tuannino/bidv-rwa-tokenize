import { executeOrder, listOrders, placeOrder } from '@/lib/bank/purchase.service';
import { httpStatusFor } from '@/lib/bank/result';

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);

  const isExecute =
    typeof body === 'object' && body !== null && 'orderId' in body && body.orderId !== undefined;

  const result = isExecute ? await executeOrder(body) : await placeOrder(body);

  return Response.json(result, {
    status: result.ok ? 200 : httpStatusFor[result.code],
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const result = await listOrders({
    chain: url.searchParams.get('chain') ?? undefined,
    investorWallet: url.searchParams.get('investorWallet') ?? undefined,
    status: url.searchParams.get('status') ?? undefined,
    limit: url.searchParams.get('limit') ?? undefined,
  });

  return Response.json(result, {
    status: result.ok ? 200 : httpStatusFor[result.code],
  });
}
