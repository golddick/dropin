import { eq } from 'drizzle-orm';
import { db } from '../../../../db';
import { inboxes } from '../../../../db/schema';
import { normalizeInboxName, validateInboxName } from '../../../../lib/inbox';
import { HttpError, route } from '../../../../lib/session';

export const GET = route(async (req: Request) => {
  const input = new URL(req.url).searchParams.get('name') ?? '';
  const name = normalizeInboxName(input);
  try {
    validateInboxName(name);
  } catch (error) {
    if (error instanceof HttpError) return Response.json({ name, available: false, error: error.message });
    throw error;
  }

  const [existing] = await db().select({ id: inboxes.id }).from(inboxes).where(eq(inboxes.name, name)).limit(1);
  return Response.json({
    name,
    available: !existing,
    ...(existing ? { error: 'That name is already taken. Please choose a different device name.' } : {}),
  }, { headers: { 'Cache-Control': 'no-store' } });
});
