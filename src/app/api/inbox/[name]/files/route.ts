import { eq } from 'drizzle-orm';
import { db } from '../../../../../db';
import { inboxItems, inboxes } from '../../../../../db/schema';
import { MAX_FILE_BYTES } from '../../../../../lib/config';
import { uploadToDropaphi } from '../../../../../lib/dropaphi';
import { normalizeInboxName, normalizeSenderName } from '../../../../../lib/inbox';
import { HttpError, route } from '../../../../../lib/session';

type Ctx = { params: Promise<{ name: string }> };

export const POST = route(async (req: Request, ctx: Ctx) => {
  const name = normalizeInboxName((await ctx.params).name);
  const [availableInbox] = await db().select({ paused: inboxes.paused, deleting: inboxes.deleting })
    .from(inboxes).where(eq(inboxes.name, name)).limit(1);
  if (!availableInbox || availableInbox.deleting) throw new HttpError(404, 'Inbox not found');
  if (availableInbox.paused) throw new HttpError(409, 'This inbox is not accepting items right now.');
  const formData = await req.formData();
  const file = formData.get('file');
  const senderName = normalizeSenderName(formData.get('senderName'));
  if (!(file instanceof File)) throw new HttpError(400, 'File required');
  if (file.size > MAX_FILE_BYTES) throw new HttpError(413, `File is over ${Math.round(MAX_FILE_BYTES / 1048576)} MB`);
  if (!process.env.DROPAPHI_DELETE_PATH) {
    throw new HttpError(503, 'Inbox file receiving is unavailable until file deletion is configured.');
  }

  let uploadedId: string | null = null;
  let result: { id: string };
  try {
    result = await db().transaction(async (tx) => {
      const [inbox] = await tx.select().from(inboxes).where(eq(inboxes.name, name)).for('update').limit(1);
      if (!inbox || inbox.deleting) throw new HttpError(404, 'Inbox not found');
      if (inbox.paused) throw new HttpError(409, 'This inbox is not accepting items right now.');
      const uploaded = await uploadToDropaphi({
        name: file.name,
        type: file.type || 'application/octet-stream',
        bytes: Buffer.from(await file.arrayBuffer()),
      }).catch(() => { throw new HttpError(502, 'Upload failed'); });
      uploadedId = uploaded.id;
      if (!uploaded.id) {
        console.error('DropAphi accepted an inbox file without returning a deletion ID.');
        throw new HttpError(502, 'The file service did not return a deletion ID. The file was not added to the inbox.');
      }
      const [item] = await tx.insert(inboxItems).values({
        inboxId: inbox.id,
        kind: 'file',
        senderName,
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        fileUrl: uploaded.url,
        fileRemoteId: uploaded.id,
        readAt: null,
      }).returning({ id: inboxItems.id });
      return item;
    });
  } catch (error) {
    if (uploadedId) {
      try {
        const { deleteFromDropaphi } = await import('../../../../../lib/dropaphi');
        const deleted = await deleteFromDropaphi(uploadedId);
        if (!deleted) console.error('Could not clean up an inbox upload after its database transaction failed.');
      } catch (cleanupError) {
        console.error('Could not clean up an inbox upload after its database transaction failed.', cleanupError);
      }
    }
    throw error;
  }
  return Response.json({ ok: true, id: result.id });
});
