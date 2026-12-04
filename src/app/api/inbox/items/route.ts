import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '../../../../db';
import { inboxItems } from '../../../../db/schema';
import { requireInboxOwner } from '../../../../lib/inbox';
import { route } from '../../../../lib/session';

export const GET = route(async (req: Request) => {
  const inbox = await requireInboxOwner(req);
  const rows = await db().select().from(inboxItems).where(eq(inboxItems.inboxId, inbox.id))
    .orderBy(asc(inboxItems.createdAt));
  return Response.json(rows.map((item) => ({
    id: item.id,
    kind: item.kind,
    senderName: item.senderName,
    text: item.text,
    fileName: item.fileName,
    fileType: item.fileType,
    fileSize: item.fileSize,
    createdAt: item.createdAt,
    readAt: item.readAt,
  })), { headers: { 'Cache-Control': 'private, no-store' } });
});

export const POST = route(async (req: Request) => {
  const inbox = await requireInboxOwner(req);
  await db().update(inboxItems).set({ readAt: new Date() })
    .where(and(eq(inboxItems.inboxId, inbox.id), isNull(inboxItems.readAt)));
  return Response.json({ ok: true });
});
