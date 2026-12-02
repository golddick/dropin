import { db } from '../../../db';
import { sessions } from '../../../db/schema';
import { SESSION_MINUTES, minutes } from '../../../lib/config';
import { addDevice, route, uniqueCode } from '../../../lib/session';

export const POST = route(async (req: Request) => {
  const { name } = await req.json().catch(() => ({}));
  const code = await uniqueCode();
  const expiresAt = new Date(Date.now() + minutes(SESSION_MINUTES));
  const [s] = await db().insert(sessions).values({ code, expiresAt }).returning();
  const d = await addDevice(s.id, name);
  return Response.json({ code, deviceId: d.id, token: d.token, expiresAt });
});
