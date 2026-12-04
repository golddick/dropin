import { eq } from 'drizzle-orm';
import { db } from '../../../../db';
import { inboxes } from '../../../../db/schema';
import { MAX_FILE_BYTES } from '../../../../lib/config';
import { normalizeInboxName } from '../../../../lib/inbox';
import { route } from '../../../../lib/session';

type Ctx = { params: Promise<{ name: string }> };

export const GET = route(async (_req: Request, ctx: Ctx) => {
  const name = normalizeInboxName((await ctx.params).name);
  const [inbox] = await db().select({ name: inboxes.name, paused: inboxes.paused, deleting: inboxes.deleting })
    .from(inboxes).where(eq(inboxes.name, name)).limit(1);
  if (!inbox || inbox.deleting) {
    return Response.json({ error: 'Inbox not found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  return Response.json({
    name: inbox.name,
    paused: inbox.paused,
    filesEnabled: Boolean(process.env.DROPAPHI_DELETE_PATH),
    maxFileBytes: MAX_FILE_BYTES,
  }, { headers: { 'Cache-Control': 'no-store' } });
});
