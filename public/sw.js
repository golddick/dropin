const CACHE_NAME = 'dropin-shell-v1';
const LEGACY_CACHE_PREFIX = 'droplink-shell-';
const PRECACHE = ['/offline.html', '/dropin-icon.svg', '/manifest.webmanifest'];
const DB_NAME = 'dropin-offline';
const LEGACY_DB_NAME = 'droplink-offline';
const STORE_NAME = 'outbox';

function openDatabase(name) {
	return new Promise((resolve, reject) => {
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

let dbMigration;

async function migrateLegacyOutbox() {
	const legacyDb = await openDatabase(LEGACY_DB_NAME);
	try {
		const records = await new Promise((resolve, reject) => {
			const request = legacyDb.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		if (!records.length) return;

		const db = await openDatabase(DB_NAME);
		try {
			await new Promise((resolve, reject) => {
				const transaction = db.transaction(STORE_NAME, 'readwrite');
				const store = transaction.objectStore(STORE_NAME);
				for (const record of records) store.put(record);
				transaction.oncomplete = resolve;
				transaction.onerror = () => reject(transaction.error);
				transaction.onabort = () => reject(transaction.error);
			});
			await new Promise((resolve, reject) => {
				const transaction = legacyDb.transaction(STORE_NAME, 'readwrite');
				transaction.objectStore(STORE_NAME).clear();
				transaction.oncomplete = resolve;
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

self.addEventListener('install', (event) => {
	event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)).catch(() => {}));
	self.skipWaiting();
});

self.addEventListener('activate', (event) => {
	event.waitUntil((async () => {
		const keys = await caches.keys();
		await Promise.all(keys.filter((key) => (key.startsWith(LEGACY_CACHE_PREFIX) || key.startsWith('dropin-shell-')) && key !== CACHE_NAME).map((key) => caches.delete(key)));
		await self.clients.claim();
	})());
});

self.addEventListener('fetch', (event) => {
	const request = event.request;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

	if (request.mode === 'navigate') {
		event.respondWith((async () => {
			try {
				const response = await fetch(request);
				if (response.ok && response.type === 'basic') {
					const cache = await caches.open(CACHE_NAME);
					await cache.put(request, response.clone());
				}
				return response;
			} catch {
				return (await caches.match(request)) ?? (await caches.match('/offline.html'));
			}
		})());
		return;
	}

	if (url.pathname.startsWith('/_next/static/') || /\.(?:css|js|svg|png|webp|ico|woff2?)$/.test(url.pathname)) {
		event.respondWith((async () => {
			const cached = await caches.match(request);
			if (cached) return cached;
			const response = await fetch(request);
			if (response.ok && response.type === 'basic') {
				const cache = await caches.open(CACHE_NAME);
				await cache.put(request, response.clone());
			}
			return response;
		})());
	}
});

function openOutbox() {
	if (!dbMigration) dbMigration = migrateLegacyOutbox();
	return dbMigration.then(() => openDatabase(DB_NAME));
}

async function getOutboxRecords() {
	const db = await openOutbox();
	const records = await new Promise((resolve, reject) => {
		const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
	db.close();
	return records;
}

async function writeOutboxRecord(record, remove = false) {
	const db = await openOutbox();
	await new Promise((resolve, reject) => {
		const transaction = db.transaction(STORE_NAME, 'readwrite');
		const store = transaction.objectStore(STORE_NAME);
		if (remove) store.delete(record.id);
		else store.put(record);
		transaction.oncomplete = resolve;
		transaction.onerror = () => reject(transaction.error);
		transaction.onabort = () => reject(transaction.error);
	});
	db.close();
}

async function notifyClients() {
	const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
	for (const client of clients) client.postMessage({ type: 'OUTBOX_UPDATED' });
}

let activeFlush;

function flushOutbox() {
	if (!activeFlush) {
		activeFlush = drainOutbox().finally(() => { activeFlush = null; });
	}
	return activeFlush;
}

async function drainOutbox() {
	let changed = false;
	try {
		const records = await getOutboxRecords();
		for (const record of records) {
			if (record.status !== 'pending') continue;
			const headers = { 'x-device-id': record.deviceId, 'x-device-token': record.token };
			const path = `/api/sessions/${encodeURIComponent(record.code)}`;
			let response;
			try {
				if (record.kind === 'text') {
					response = await fetch(`${path}/items`, {
						method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
						body: JSON.stringify({ text: record.text }),
					});
				} else {
					const body = new FormData();
					if (record.file) body.append('file', record.file, record.fileName || 'file');
					response = await fetch(`${path}/files`, { method: 'POST', headers, body });
				}
			} catch {
				break;
			}

			if (response.ok) {
				await writeOutboxRecord(record, true);
				changed = true;
			} else if (response.status >= 400 && response.status < 500 && ![408, 425, 429].includes(response.status)) {
				await writeOutboxRecord({ ...record, status: 'failed', error: `Server rejected it (${response.status})` });
				changed = true;
			} else {
				break;
			}
		}
	} catch {
		return;
	}
	if (changed) await notifyClients();
}

self.addEventListener('message', (event) => {
	if (event.data?.type === 'FLUSH_OUTBOX') event.waitUntil(flushOutbox());
});

self.addEventListener('sync', (event) => {
	if (event.tag === 'dropin-outbox' || event.tag === 'droplink-outbox') event.waitUntil(flushOutbox());
});
