import { and, eq } from 'drizzle-orm';
import { db } from '../../../../../../../db';
import { items } from '../../../../../../../db/schema';
import { HttpError, requireDevice, route } from '../../../../../../../lib/session';

type Ctx = { params: Promise<{ code: string; itemId: string }> };

export const GET = route(async (req: Request, ctx: Ctx) => {
  const { code, itemId } = await ctx.params;
  const { session } = await requireDevice(req, code);
  const [item] = await db().select().from(items)
    .where(and(eq(items.id, itemId), eq(items.sessionId, session.id))).limit(1);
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