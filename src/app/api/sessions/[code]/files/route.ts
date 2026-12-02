import { db } from '../../../../../db';
import { items } from '../../../../../db/schema';
import { FILE_TTL_HOURS, MAX_FILE_BYTES, hours } from '../../../../../lib/config';
import { uploadToDropaphi } from '../../../../../lib/dropaphi';
import { HttpError, extendSession, requireDevice, route } from '../../../../../lib/session';

type Ctx = { params: Promise<{ code: string }> };

export const POST = route(async (req: Request, ctx: Ctx) => {
  const { session, device } = await requireDevice(req, (await ctx.params).code);
  const file = (await req.formData()).get('file');
  if (!(file instanceof File)) throw new HttpError(400, 'File required');
  if (file.size > MAX_FILE_BYTES) throw new HttpError(413, `File is over ${Math.round(MAX_FILE_BYTES / 1048576)} MB`);
  const up = await uploadToDropaphi({
    name: file.name, type: file.type || 'application/octet-stream', bytes: Buffer.from(await file.arrayBuffer()),
  }).catch(() => { throw new HttpError(502, 'Upload failed'); });
  await db().insert(items).values({
    sessionId: session.id, fromDeviceId: device.id, kind: 'file', fileName: file.name, fileType: file.type,
    fileSize: file.size, fileUrl: up.url, fileRemoteId: up.id, expiresAt: new Date(Date.now() + hours(FILE_TTL_HOURS)),
  });
  await extendSession(session);
  return Response.json({ ok: true });
});
