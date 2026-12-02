import { and, asc, eq, gt } from 'drizzle-orm';
import { db } from '../../../../../db';
import { devices, items } from '../../../../../db/schema';
import { FILE_TTL_HOURS, hours } from '../../../../../lib/config';
import { HttpError, extendSession, requireDevice, route } from '../../../../../lib/session';

type Ctx = { params: Promise<{ code: string }> };

export const GET = route(async (req: Request, ctx: Ctx) => {
  const { session, device } = await requireDevice(req, (await ctx.params).code);
  const rows = await db().select().from(items)
    .where(and(eq(items.sessionId, session.id), gt(items.expiresAt, new Date()))).orderBy(asc(items.createdAt));
  const devs = await db().select({ id: devices.id, name: devices.name }).from(devices).where(eq(devices.sessionId, session.id));
  return Response.json({
    expiresAt: session.expiresAt, you: device.id, devices: devs,
    items: rows.map((r) => ({
      id: r.id, kind: r.kind, from: r.fromDeviceId, text: r.text, fileName: r.fileName,
      fileSize: r.fileSize, fileUrl: r.fileUrl, createdAt: r.createdAt,
    })),
  });
});

export const POST = route(async (req: Request, ctx: Ctx) => {
  const { session, device } = await requireDevice(req, (await ctx.params).code);
  const { text } = await req.json().catch(() => ({}));
  if (typeof text !== 'string' || !text.trim()) throw new HttpError(400, 'Text required');
  if (text.length > 20_000) throw new HttpError(413, 'Text is too long');
  await db().insert(items).values({
    sessionId: session.id, fromDeviceId: device.id, kind: 'text', text,
    expiresAt: new Date(Date.now() + hours(FILE_TTL_HOURS)),
  });
  await extendSession(session);
  return Response.json({ ok: true });
});
