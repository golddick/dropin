import { eq } from 'drizzle-orm';
import { db } from '../../../../db';
import { items, sessions } from '../../../../db/schema';
import { purgeExpiredItems, requireDevice, route } from '../../../../lib/session';

type Ctx = { params: Promise<{ code: string }> };

// End the session now: expire it and delete its files.
export const DELETE = route(async (req: Request, ctx: Ctx) => {
  const { session } = await requireDevice(req, (await ctx.params).code);
  const now = new Date();
  await db().update(items).set({ expiresAt: now }).where(eq(items.sessionId, session.id));
  await db().update(sessions).set({ expiresAt: now }).where(eq(sessions.id, session.id));
  await purgeExpiredItems();
  return Response.json({ ok: true });
});
