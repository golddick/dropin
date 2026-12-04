import { and, eq } from 'drizzle-orm';
import { db } from '../../../../../db';
import { inboxItems } from '../../../../../db/schema';
import { deleteFromDropaphi } from '../../../../../lib/dropaphi';
import { requireInboxOwner } from '../../../../../lib/inbox';
import { HttpError, route } from '../../../../../lib/session';

type Ctx = { params: Promise<{ itemId: string }> };

export const DELETE = route(async (req: Request, ctx: Ctx) => {
  const inbox = await requireInboxOwner(req);
  const { itemId } = await ctx.params;
  const [item] = await db().select().from(inboxItems)
    .where(and(eq(inboxItems.id, itemId), eq(inboxItems.inboxId, inbox.id))).limit(1);
  if (!item) throw new HttpError(404, 'Inbox item not found');

  if (item.kind === 'file') {
    if (!item.fileRemoteId) {
      throw new HttpError(503, 'This file is missing its deletion ID and cannot be safely deleted.');
    }
    const deleted = await deleteFromDropaphi(item.fileRemoteId);
    if (deleted === null) {
      throw new HttpError(503, 'File deletion is not configured. Configure DROPAPHI_DELETE_PATH before deleting this file.');
    }
    if (!deleted) throw new HttpError(502, 'Could not delete the file. Please try again.');
  }

  await db().delete(inboxItems).where(and(eq(inboxItems.id, item.id), eq(inboxItems.inboxId, inbox.id)));
  return Response.json({ deleted: true }, { headers: { 'Cache-Control': 'private, no-store' } });
});
