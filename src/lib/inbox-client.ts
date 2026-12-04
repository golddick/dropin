export type InboxCredentials = { name: string; ownerToken: string };
export type InboxInfo = { name: string; paused: boolean; unreadCount: number };
export type InboxItem = {
  id: string;
  kind: 'text' | 'file';
  senderName: string | null;
  text: string | null;
  fileName: string | null;
  fileType: string | null;
  fileSize: number | null;
  createdAt: string;
  readAt: string | null;
};

const OWNER_KEY = 'dropin:inbox:owner';

export function normalizeInboxName(input: string) {
  return input.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
    .slice(0, 24);
}

export function loadInboxCredentials(): InboxCredentials | null {
  try {
    const saved = localStorage.getItem(OWNER_KEY);
    if (!saved) return null;
    const credentials = JSON.parse(saved) as InboxCredentials;
    return typeof credentials.name === 'string' && typeof credentials.ownerToken === 'string'
      ? credentials
      : null;
  } catch {
    return null;
  }
}

export function saveInboxCredentials(credentials: InboxCredentials) {
  localStorage.setItem(OWNER_KEY, JSON.stringify(credentials));
}

export function clearInboxCredentials() {
  localStorage.removeItem(OWNER_KEY);
}

export async function inboxRequest(path: string, ownerToken: string, init: RequestInit = {}) {
  return fetch(path, {
    ...init,
    headers: {
      ...init.headers,
      'x-inbox-token': ownerToken,
    },
  });
}
