import { lt } from 'drizzle-orm';
import { db } from '../../../../db';
import { sessions } from '../../../../db/schema';
import { hours } from '../../../../lib/config';
import { purgeExpiredItems } from '../../../../lib/session';

export async function GET(req: Request) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return new Response('Unauthorized', { status: 401 });
  const result = await purgeExpiredItems();
  // Sessions are dropped a day after they end; devices and items cascade.
  await db().delete(sessions).where(lt(sessions.expiresAt, new Date(Date.now() - hours(24))));
  return Response.json(result);
}
