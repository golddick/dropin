import { and, eq, isNull, sql } from 'drizzle-orm';
import { db } from '../../../db';
import { inboxItems, inboxes } from '../../../db/schema';
import { createInboxCredentials, normalizeInboxName, requireInboxOwner, validateInboxName, secretsMatch } from '../../../lib/inbox';
import { HttpError, route } from '../../../lib/session';

export const POST = route(async (req: Request) => {
  const body = await req.json().catch(() => ({}));
  const name = normalizeInboxName(typeof body.name === 'string' ? body.name : '');
  validateInboxName(name);
  const credentials = createInboxCredentials();
  try {
    await db().insert(inboxes).values({
      name,
      ownerTokenHash: credentials.ownerTokenHash,
      recoveryKeyHash: credentials.recoveryKeyHash,
    });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
      throw new HttpError(409, 'That name is already taken. Please choose a different device name.');
    }
    throw error;
  }
  return Response.json(
    { name, ownerToken: credentials.ownerToken, recoveryKey: credentials.recoveryKey },
    { headers: { 'Cache-Control': 'no-store' } },
  );
});

export const GET = route(async (req: Request) => {
  const inbox = await requireInboxOwner(req);
  const [unread] = await db().select({ count: sql<number>`count(*)::int` }).from(inboxItems)
    .where(and(eq(inboxItems.inboxId, inbox.id), isNull(inboxItems.readAt)));
  return Response.json(
    { name: inbox.name, paused: inbox.paused, unreadCount: unread.count },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
});

export const PATCH = route(async (req: Request) => {
  const inbox = await requireInboxOwner(req);
  const body = await req.json().catch(() => ({}));
  if (typeof body.paused !== 'boolean') throw new HttpError(400, 'Paused must be true or false');
  const [updated] = await db().update(inboxes).set({ paused: body.paused })
    .where(eq(inboxes.id, inbox.id)).returning({ name: inboxes.name, paused: inboxes.paused });
  return Response.json(updated, { headers: { 'Cache-Control': 'private, no-store' } });
});

export const DELETE = route(async (req: Request) => {
  const inbox = await requireInboxOwner(req);
  const [locked] = await db().update(inboxes).set({ deleting: true, paused: true })
    .where(and(eq(inboxes.id, inbox.id), eq(inboxes.deleting, false))).returning({ id: inboxes.id });
  if (!locked) throw new HttpError(409, 'Inbox deletion is already in progress');

  try {
    const { deleteFromDropaphi } = await import('../../../lib/dropaphi');
    const rows = await db().select().from(inboxItems).where(eq(inboxItems.inboxId, inbox.id));
    for (const item of rows) {
      if (item.kind === 'file' && !item.fileRemoteId) {
        throw new HttpError(503, 'A stored file is missing its deletion ID. The inbox name is still reserved.');
      }
      if (item.fileRemoteId) {
        const deleted = await deleteFromDropaphi(item.fileRemoteId);
        if (deleted === null) {
          throw new HttpError(503, 'File deletion is not configured. Configure DROPAPHI_DELETE_PATH before deleting this inbox.');
        }
        if (!deleted) {
          throw new HttpError(502, 'Could not delete every inbox file. The inbox name is still reserved; retry deletion.');
        }
      }
      await db().delete(inboxItems).where(eq(inboxItems.id, item.id));
    }
    await db().delete(inboxes).where(eq(inboxes.id, inbox.id));
  } catch (error) {
    await db().update(inboxes).set({ deleting: false, paused: inbox.paused }).where(eq(inboxes.id, inbox.id));
    throw error;
  }
  return Response.json({ deleted: true }, { headers: { 'Cache-Control': 'private, no-store' } });
});

export const PUT = route(async (req: Request) => {
  const body = await req.json().catch(() => ({}));
  const name = normalizeInboxName(typeof body.name === 'string' ? body.name : '');
  validateInboxName(name);
  if (typeof body.recoveryKey !== 'string' || !body.recoveryKey) throw new HttpError(400, 'Recovery key required');
  const credentials = createInboxCredentials();
  const inbox = await db().transaction(async (tx) => {
    const [existing] = await tx.select().from(inboxes).where(eq(inboxes.name, name)).for('update').limit(1);
    if (!existing || !secretsMatch(body.recoveryKey, existing.recoveryKeyHash)) {
      throw new HttpError(401, 'Name or recovery key is incorrect.');
    }
    if (existing.deleting) throw new HttpError(409, 'Inbox deletion is already in progress');
    await tx.update(inboxes).set({
      ownerTokenHash: credentials.ownerTokenHash,
      recoveryKeyHash: credentials.recoveryKeyHash,
    }).where(eq(inboxes.id, existing.id));
    return existing;
  });
  return Response.json(
    { name: inbox.name, ownerToken: credentials.ownerToken, recoveryKey: credentials.recoveryKey },
    { headers: { 'Cache-Control': 'no-store' } },
  );
});

export const OPTIONS = () => new Response(null, { status: 204 });
