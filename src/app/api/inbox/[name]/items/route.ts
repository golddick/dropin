import { and, eq } from 'drizzle-orm';
import { db } from '../../../../../db';
import { inboxItems, inboxes } from '../../../../../db/schema';
import { normalizeInboxName, normalizeSenderName } from '../../../../../lib/inbox';
import { HttpError, route } from '../../../../../lib/session';

type Ctx = { params: Promise<{ name: string }> };

export const POST = route(async (req: Request, ctx: Ctx) => {
  const name = normalizeInboxName((await ctx.params).name);
  const body = await req.json().catch(() => ({}));
  if (typeof body.text !== 'string' || !body.text.trim()) throw new HttpError(400, 'Text required');
  if (body.text.length > 20_000) throw new HttpError(413, 'Text is too long');
  const senderName = normalizeSenderName(body.senderName);

  const result = await db().transaction(async (tx) => {
    const [inbox] = await tx.select().from(inboxes).where(eq(inboxes.name, name)).for('update').limit(1);
    if (!inbox || inbox.deleting) throw new HttpError(404, 'Inbox not found');
    if (inbox.paused) throw new HttpError(409, 'This inbox is not accepting items right now.');
    const [item] = await tx.insert(inboxItems).values({
      inboxId: inbox.id, kind: 'text', senderName, text: body.text, readAt: null,
    }).returning({ id: inboxItems.id });
    return item;
  });
  return Response.json({ ok: true, id: result.id });
});
