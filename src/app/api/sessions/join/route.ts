import { eq } from 'drizzle-orm';
import { db } from '../../../../db';
import { devices } from '../../../../db/schema';
import { MAX_DEVICES } from '../../../../lib/config';
import { HttpError, addDevice, getLiveSession, route } from '../../../../lib/session';

export const POST = route(async (req: Request) => {
  const { code, name } = await req.json().catch(() => ({}));
  if (!code) throw new HttpError(400, 'Code required');
  const s = await getLiveSession(String(code));
  const existing = await db().select({ id: devices.id }).from(devices).where(eq(devices.sessionId, s.id));
  if (existing.length >= MAX_DEVICES) throw new HttpError(409, 'This session is full');
  const d = await addDevice(s.id, name);
  return Response.json({ code: s.code, deviceId: d.id, token: d.token, expiresAt: s.expiresAt });
});
