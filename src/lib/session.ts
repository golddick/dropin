import { randomBytes } from 'node:crypto';
import { and, eq, lt } from 'drizzle-orm';
import { db } from '../db';
import { devices, items, sessions } from '../db/schema';
import { SESSION_MAX_MINUTES, SESSION_MINUTES, minutes } from './config';
import { deleteFromDropaphi } from './dropaphi';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function route<C>(fn: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C) => {
    try { return await fn(req, ctx); }
    catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      console.error(e);
      return Response.json({ error: 'Server error' }, { status: 500 });
    }
  };
}

const A = ['tiger', 'maple', 'cobalt', 'coral', 'olive', 'amber', 'river', 'comet', 'pearl', 'cedar', 'falcon', 'lunar'];
const B = ['blue', 'sand', 'fox', 'key', 'moss', 'ember', 'wave', 'stone', 'pine', 'drift', 'spark', 'gold'];
const pick = (l: string[]) => l[randomBytes(1)[0] % l.length];

export async function uniqueCode() {
  for (let i = 0; i < 8; i++) {
    const code = `${pick(A)}-${pick(B)}-${10 + (randomBytes(1)[0] % 90)}`;
    const [hit] = await db().select({ id: sessions.id }).from(sessions).where(eq(sessions.code, code)).limit(1);
    if (!hit) return code;
  }
  throw new HttpError(503, 'Could not create a code, try again');
}

export async function addDevice(sessionId: string, name: string) {
  const [d] = await db().insert(devices).values({
    sessionId, name: (name || 'Device').slice(0, 40), token: randomBytes(24).toString('base64url'),
  }).returning();
  return d;
}

export async function getLiveSession(code: string) {
  const [s] = await db().select().from(sessions).where(eq(sessions.code, code.trim().toLowerCase())).limit(1);
  if (!s) throw new HttpError(404, 'Session not found');
  if (s.expiresAt <= new Date()) throw new HttpError(410, 'Session expired');
  return s;
}

export async function requireDevice(req: Request, code: string) {
  const session = await getLiveSession(code);
  const id = req.headers.get('x-device-id');
  const token = req.headers.get('x-device-token');
  if (!id || !token) throw new HttpError(401, 'Not paired');
  const [device] = await db().select().from(devices)
    .where(and(eq(devices.id, id), eq(devices.sessionId, session.id), eq(devices.token, token))).limit(1);
  if (!device) throw new HttpError(401, 'Not paired');
  return { session, device };
}

export async function extendSession(s: { id: string; createdAt: Date }) {
  const next = new Date(Math.min(Date.now() + minutes(SESSION_MINUTES), s.createdAt.getTime() + minutes(SESSION_MAX_MINUTES)));
  await db().update(sessions).set({ expiresAt: next }).where(eq(sessions.id, s.id));
  return next;
}

/** Deletes items past their expiry (and their DropAphi files). */
export async function purgeExpiredItems() {
  const old = await db().select().from(items).where(lt(items.expiresAt, new Date()));
  let removed = 0, remoteDeleteConfigured = true;
  for (const it of old) {
    if (it.fileRemoteId) {
      const ok = await deleteFromDropaphi(it.fileRemoteId);
      if (ok === null) remoteDeleteConfigured = false;
      else if (!ok) continue; // keep the row so the next run retries
    }
    await db().delete(items).where(eq(items.id, it.id));
    removed++;
  }
  return { removed, remoteDeleteConfigured };
}
