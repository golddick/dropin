export type Creds = { code: string; deviceId: string; token: string };
export type Item = {
  id: string; kind: 'text' | 'file'; from: string; text: string | null;
  fileName: string | null; fileSize: number | null; fileUrl: string | null; createdAt: string;
};
export type State = { expiresAt: string; you: string; devices: { id: string; name: string }[]; items: Item[] };

const key = (code: string) => `dropin:${code}`;
export const loadCreds = (code: string): Creds | null => {
  try {
    const storageKey = key(code);
    const legacyKey = `droplink:${code}`;
    const saved = localStorage.getItem(storageKey) ?? localStorage.getItem(legacyKey);
    if (!saved) return null;
    const creds = JSON.parse(saved);
    localStorage.setItem(storageKey, saved);
    localStorage.removeItem(legacyKey);
    return creds;
  } catch { return null; }
};
export const saveCreds = (c: Creds) => {
  localStorage.setItem(key(c.code), JSON.stringify(c));
  localStorage.removeItem(`droplink:${c.code}`);
};
export const clearCreds = (code: string) => {
  localStorage.removeItem(key(code));
  localStorage.removeItem(`droplink:${code}`);
};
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

export function uploadFile(c: Creds, file: File, onProgress: (progress: number) => void) {
  return new Promise<Response>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', `/api/sessions/${encodeURIComponent(c.code)}/files`);
    request.setRequestHeader('x-device-id', c.deviceId);
    request.setRequestHeader('x-device-token', c.token);
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    });
    request.addEventListener('load', () => {
      resolve(new Response(request.responseText, { status: request.status, statusText: request.statusText }));
    });
    request.addEventListener('error', () => reject(new TypeError('Network request failed')));
    request.addEventListener('abort', () => reject(new DOMException('Upload aborted', 'AbortError')));
    const body = new FormData();
    body.append('file', file, file.name);
    request.send(body);
  });
}
