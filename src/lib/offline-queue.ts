import type { Creds } from './client';

type OutboxRecord = {
  id: string;
  code: string;
  deviceId: string;
  token: string;
  kind: 'text' | 'file';
  text?: string;
  file?: Blob;
  fileName?: string;
  fileType?: string;
  createdAt: number;
  status: 'pending' | 'failed';
  error?: string;
};

export type OutboxSummary = Pick<OutboxRecord, 'id' | 'kind' | 'fileName' | 'createdAt' | 'status' | 'error'>;

const DB_NAME = 'dropin-offline';
const LEGACY_DB_NAME = 'droplink-offline';
const STORE_NAME = 'outbox';

function openDatabase(name: string) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

let dbMigration: Promise<void> | undefined;

async function migrateLegacyDatabase() {
  const legacyDb = await openDatabase(LEGACY_DB_NAME);
  try {
    const records = await new Promise<OutboxRecord[]>((resolve, reject) => {
      const request = legacyDb.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result as OutboxRecord[]);
      request.onerror = () => reject(request.error);
    });
    if (!records.length) return;

    const db = await openDatabase(DB_NAME);
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        for (const record of records) store.put(record);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
      await new Promise<void>((resolve, reject) => {
        const transaction = legacyDb.transaction(STORE_NAME, 'readwrite');
        transaction.objectStore(STORE_NAME).clear();
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
    } finally {
      db.close();
    }
  } finally {
    legacyDb.close();
  }
}

async function openDb() {
  if (!dbMigration) dbMigration = migrateLegacyDatabase();
  await dbMigration;
  return openDatabase(DB_NAME);
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function putRecord(record: OutboxRecord) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(record);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  db.close();
}

async function getRecords(): Promise<OutboxRecord[]> {
  const db = await openDb();
  const records = await new Promise<OutboxRecord[]>((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result as OutboxRecord[]);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return records;
}

export async function queueText(creds: Creds, text: string) {
  await putRecord({ id: makeId(), ...creds, kind: 'text', text, createdAt: Date.now(), status: 'pending' });
}

export async function queueFile(creds: Creds, file: File) {
  await putRecord({
    id: makeId(), ...creds, kind: 'file', file, fileName: file.name, fileType: file.type,
    createdAt: Date.now(), status: 'pending',
  });
}

export async function listOutbox(code: string): Promise<OutboxSummary[]> {
  return (await getRecords()).filter((record) => record.code === code)
    .map(({ id, kind, fileName, createdAt, status, error }) => ({ id, kind, fileName, createdAt, status, error }));
}

export async function removeQueued(id: string) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  db.close();
}

export async function retryQueued(id: string) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(id);
    request.onsuccess = () => {
      if (request.result) store.put({ ...request.result, status: 'pending', error: undefined });
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  db.close();
}

async function updateFailure(record: OutboxRecord, error: string) {
  await putRecord({ ...record, status: 'failed', error });
}

async function deliver(record: OutboxRecord) {
  const headers = { 'x-device-id': record.deviceId, 'x-device-token': record.token };
  const path = `/api/sessions/${encodeURIComponent(record.code)}`;
  let response: Response;
  try {
    if (record.kind === 'text') {
      response = await fetch(`${path}/items`, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: record.text }),
      });
    } else {
      const body = new FormData();
      if (record.file) body.append('file', record.file, record.fileName ?? 'file');
      response = await fetch(`${path}/files`, { method: 'POST', headers, body });
    }
  } catch {
    return 'pending' as const;
  }
  if (response.ok) {
    await removeQueued(record.id);
    return 'sent' as const;
  }
  if (response.status >= 400 && response.status < 500 && ![408, 425, 429].includes(response.status)) {
    await updateFailure(record, `Server rejected it (${response.status})`);
    return 'failed' as const;
  }
  return 'pending' as const;
}

export async function flushOutboxInPage() {
  for (const record of await getRecords()) {
    if (record.status !== 'pending') continue;
    if (await deliver(record) === 'pending') break;
  }
}

export async function requestOutboxSync() {
  if (!('serviceWorker' in navigator)) return flushOutboxInPage();
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const worker = navigator.serviceWorker.controller ?? registration?.active;
    if (!worker) return flushOutboxInPage();
    worker.postMessage({ type: 'FLUSH_OUTBOX' });
    const syncRegistration = registration as (ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    }) | undefined;
    await syncRegistration?.sync?.register('dropin-outbox').catch(() => {});
  } catch {
    await flushOutboxInPage();
  }
}