export type Creds = { code: string; deviceId: string; token: string };
export type Item = {
  id: string; kind: 'text' | 'file'; from: string; text: string | null;
  fileName: string | null; fileSize: number | null; fileUrl: string | null; createdAt: string;
};
export type State = { expiresAt: string; you: string; devices: { id: string; name: string }[]; items: Item[] };

const key = (code: string) => `droplink:${code}`;
export const loadCreds = (code: string): Creds | null => {
  try { return JSON.parse(localStorage.getItem(key(code)) ?? 'null'); } catch { return null; }
};
export const saveCreds = (c: Creds) => localStorage.setItem(key(c.code), JSON.stringify(c));
export const clearCreds = (code: string) => localStorage.removeItem(key(code));
export const getName = () => localStorage.getItem('droplink:name') ?? '';
export const setName = (n: string) => localStorage.setItem('droplink:name', n);

export async function createSession(name: string): Promise<Creds> {
  const r = await fetch('/api/sessions', { method: 'POST', body: JSON.stringify({ name }) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  return { code: j.code, deviceId: j.deviceId, token: j.token };
}

export async function joinSession(code: string, name: string): Promise<Creds> {
  const r = await fetch('/api/sessions/join', { method: 'POST', body: JSON.stringify({ code, name }) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  return { code: j.code, deviceId: j.deviceId, token: j.token };
}

export function call(c: Creds, path: string, init: RequestInit = {}) {
  return fetch(`/api/sessions/${c.code}${path}`, {
    ...init,
    headers: { ...(init.headers as object), 'x-device-id': c.deviceId, 'x-device-token': c.token },
  });
}
