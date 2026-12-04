import { and, eq } from 'drizzle-orm';
import { db } from '../../../../../../db';
import { inboxItems } from '../../../../../../db/schema';
import { requireInboxOwner } from '../../../../../../lib/inbox';
import { HttpError, route } from '../../../../../../lib/session';

type Ctx = { params: Promise<{ itemId: string }> };

export const GET = route(async (req: Request, ctx: Ctx) => {
  const inbox = await requireInboxOwner(req);
  const { itemId } = await ctx.params;
  const [item] = await db().select().from(inboxItems)
    .where(and(eq(inboxItems.id, itemId), eq(inboxItems.inboxId, inbox.id))).limit(1);
  if (!item || item.kind !== 'file' || !item.fileUrl) throw new HttpError(404, 'File not found');
  let url: URL;
  try { url = new URL(item.fileUrl); }
  catch { throw new HttpError(502, 'File URL is invalid'); }
  if (url.protocol !== 'https:') throw new HttpError(502, 'File URL is not secure');
  const remote = await fetch(url);
  if (!remote.ok || !remote.body) throw new HttpError(502, 'Could not retrieve file');
  const fileName = item.fileName || 'download';
  const fallbackName = fileName.replace(/[\r\n"\\]/g, '_').replace(/[^\x20-\x7E]/g, '_');
  const encodedName = encodeURIComponent(fileName).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  const contentType = item.fileType && /^[\w.+-]+\/[\w.+-]+$/.test(item.fileType)
    ? item.fileType
    : 'application/octet-stream';
  return new Response(remote.body, {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${fallbackName}"; filename*=UTF-8''${encodedName}`,
      'Cache-Control': 'private, no-store',
    },
  });
});
