import { buildInfo } from '@/lib/config/build-info';

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ ok: true, data: buildInfo() }, { status: 200 });
}
