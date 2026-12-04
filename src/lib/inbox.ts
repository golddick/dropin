import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { inboxes } from '../db/schema';
import { HttpError } from './session';

const RESERVED_NAMES = new Set([
  'app', 'api', 's', 'to', 'admin', 'privacy', 'terms', 'login', 'www',
  'droplink', 'support', 'help',
]);

export function normalizeInboxName(input: string) {
  return input.trim().toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 24);
}

export function validateInboxName(name: string) {
  if (name.length < 3 || name.length > 24 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(name)) {
    throw new HttpError(400, 'Use 3 to 24 lowercase letters, numbers, or hyphens. Names cannot start or end with a hyphen.');
  }
  if (RESERVED_NAMES.has(name)) throw new HttpError(400, 'That device name is reserved.');
  return name;
}

export function hashInboxSecret(secret: string) {
  return createHash('sha256').update(secret).digest('hex');
}

export function secretsMatch(secret: string, storedHash: string) {
  const candidate = Buffer.from(hashInboxSecret(secret), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return candidate.length === stored.length && timingSafeEqual(candidate, stored);
}

function createSecret() {
  return randomBytes(32).toString('base64url');
}

export function createInboxCredentials() {
  const ownerToken = createSecret();
  const recoveryKey = createSecret();
  return {
    ownerToken,
    recoveryKey,
    ownerTokenHash: hashInboxSecret(ownerToken),
    recoveryKeyHash: hashInboxSecret(recoveryKey),
  };
}

export function normalizeSenderName(value: unknown) {
  if (typeof value !== 'string') return 'A visitor';
  return value.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 40) || 'A visitor';
}

export async function requireInboxOwner(req: Request) {
  const token = req.headers.get('x-inbox-token');
  if (!token) throw new HttpError(401, 'Inbox owner token required');
  const tokenHash = hashInboxSecret(token);
  const [inbox] = await db().select().from(inboxes).where(eq(inboxes.ownerTokenHash, tokenHash)).limit(1);
  if (!inbox || !secretsMatch(token, inbox.ownerTokenHash)) throw new HttpError(401, 'Inbox owner token is invalid');
  if (inbox.deleting) throw new HttpError(409, 'Inbox deletion is already in progress');
  return inbox;
}
