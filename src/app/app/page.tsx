'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSession, joinSession, saveCreds } from '../../lib/client';
import {
  clearInboxCredentials,
  inboxRequest,
  loadInboxCredentials,
  type InboxCredentials,
  type InboxInfo,
  type InboxItem,
} from '../../lib/inbox-client';
import HomeTabs from './components/HomeTabs';
import InboxDashboard from './components/InboxDashboard';
import InboxSetup from './components/InboxSetup';
import LiveSessionActions from './components/LiveSessionActions';

export default function Home() {
  const router = useRouter();
  const [startName, setStartName] = useState('This device');
  const [joinName, setJoinName] = useState('This device');
  const [code, setCode] = useState('');
  const [sessionError, setSessionError] = useState('');
  const [sessionBusy, setSessionBusy] = useState(false);
  const [inboxLookupBusy, setInboxLookupBusy] = useState(false);
  const [owner, setOwner] = useState<InboxCredentials | null>(null);
  const [inboxInfo, setInboxInfo] = useState<InboxInfo | null>(null);
  const [inboxItems, setInboxItems] = useState<InboxItem[]>([]);
  const [inboxError, setInboxError] = useState('');
  const [inboxBusy, setInboxBusy] = useState(false);
  const [ownerReady, setOwnerReady] = useState(false);
  const [tab, setTab] = useState<'live' | 'inbox'>('live');
  const [recoveryKey, setRecoveryKey] = useState('');

  const refreshInbox = useCallback(async (credentials: InboxCredentials) => {
    try {
      const [infoResponse, itemsResponse] = await Promise.all([
        inboxRequest('/api/inbox', credentials.ownerToken),
        inboxRequest('/api/inbox/items', credentials.ownerToken),
      ]);
      if (infoResponse.status === 401 || itemsResponse.status === 401) {
        clearInboxCredentials();
        setOwner(null);
        setInboxInfo(null);
        setInboxItems([]);
        setInboxError('This device no longer has access. Reclaim your inbox with its recovery key.');
        return;
      }
      if (!infoResponse.ok || !itemsResponse.ok) {
        throw new Error('Could not load inbox. Check your connection and try again.');
      }

      const info = await infoResponse.json() as InboxInfo;
      const items = await itemsResponse.json() as InboxItem[];
      setInboxInfo(info);
      setInboxItems(items);
      setOwner((current) => current ? { ...current, name: info.name } : current);
      setInboxError('');
    } catch (error) {
      setInboxError((error as Error).message);
    }
  }, []);

  useEffect(() => {
    const credentials = loadInboxCredentials();
    setOwner(credentials);
    setOwnerReady(true);
    if (credentials) void refreshInbox(credentials);
  }, [refreshInbox]);

  useEffect(() => {
    if (!owner) return;
    const timer = window.setInterval(() => { void refreshInbox(owner); }, 15_000);
    return () => window.clearInterval(timer);
  }, [owner, refreshInbox]);

  async function startSession() {
    await openSession(() => createSession(startName.trim() || 'This device'));
  }

  async function joinLiveSession() {
    await openSession(() => joinSession(code, joinName.trim() || 'This device'));
  }

  async function findInbox() {
    const name = code.trim();
    if (!name) return;

    setInboxLookupBusy(true);
    setSessionError('');
    try {
      const response = await fetch(`/api/inbox/${encodeURIComponent(name)}`);
      const result = await response.json() as { name?: unknown; error?: unknown };
      if (!response.ok) {
        throw new Error(typeof result.error === 'string' ? result.error : 'Could not find that inbox.');
      }
      if (typeof result.name !== 'string') {
        throw new Error('The inbox lookup returned an invalid response.');
      }
      router.push(`/to/${encodeURIComponent(result.name)}`);
    } catch (error) {
      setSessionError((error as Error).message);
    } finally {
      setInboxLookupBusy(false);
    }
  }

  async function openSession(create: () => ReturnType<typeof createSession>) {
    setSessionBusy(true);
    setSessionError('');
    try {
      const credentials = await create();
      saveCreds(credentials);
      router.push(`/s/${credentials.code}`);
    } catch (error) {
      setSessionError((error as Error).message);
      setSessionBusy(false);
    }
  }

  function handleInboxOwned(credentials: InboxCredentials, key: string, storageWarning: string) {
    setOwner(credentials);
    setRecoveryKey(key);
    setInboxError(storageWarning);
    setTab('inbox');
    void refreshInbox(credentials);
  }

  async function selectInboxTab() {
    setTab('inbox');
    if (!owner) return;
    await refreshInbox(owner);
  }

  async function togglePaused() {
    if (!owner || !inboxInfo) return;
    setInboxBusy(true);
    setInboxError('');
    try {
      const response = await inboxRequest('/api/inbox', owner.ownerToken, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paused: !inboxInfo.paused }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Could not update inbox settings.');
      setInboxInfo((current) => current ? { ...current, paused: result.paused } : current);
    } catch (error) {
      setInboxError((error as Error).message);
    } finally {
      setInboxBusy(false);
    }
  }

  async function deleteInbox() {
    if (!owner) return;
    setInboxBusy(true);
    setInboxError('');
    try {
      const response = await inboxRequest('/api/inbox', owner.ownerToken, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Could not delete inbox.');
      clearInboxCredentials();
      setOwner(null);
      setInboxInfo(null);
      setInboxItems([]);
      setRecoveryKey('');
      setTab('live');
    } catch (error) {
      setInboxError((error as Error).message);
    } finally {
      setInboxBusy(false);
    }
  }

  function disconnectOwnerDevice() {
    clearInboxCredentials();
    setOwner(null);
    setInboxInfo(null);
    setInboxItems([]);
    setRecoveryKey('');
    setTab('live');
    setInboxError('This device was disconnected. Reclaim your inbox with its recovery key to use it here again.');
  }

  function handleInboxItemDeleted(itemId: string, wasUnread: boolean) {
    setInboxItems((current) => current.filter((item) => item.id !== itemId));
    if (wasUnread) {
      setInboxInfo((current) => current
        ? { ...current, unreadCount: Math.max(0, current.unreadCount - 1) }
        : current);
    }
  }

  if (!ownerReady) return null;

  return (
    <main className="wrap app-page">
      <header className="app-topbar">
        <div className="app-brand">
          <img src="/dropin-icon.svg" alt="" width={32} height={32} />
          <span>DropLink</span>
        </div>
        <HomeTabs
          active={tab}
          onSelectLive={() => setTab('live')}
          onSelectInbox={() => void selectInboxTab()}
        />
      </header>
      {!(owner && tab === 'inbox') && <div className="app-intro">
        <h1>Send anything to any device.</h1>
        <p className="muted">Start a live session, join with a code, or claim an inbox that receives files while you are offline.</p>
      </div>}
      {tab === 'live' && <>
        <LiveSessionActions
          startName={startName}
          joinName={joinName}
          code={code}
          busy={sessionBusy}
          inboxLookupBusy={inboxLookupBusy}
          error={sessionError}
          onStartNameChange={setStartName}
          onJoinNameChange={setJoinName}
          onCodeChange={setCode}
          onStart={() => void startSession()}
          onJoin={() => void joinLiveSession()}
          onFindInbox={() => void findInbox()}
        />
        {!owner && <InboxSetup onOwned={handleInboxOwned} />}
      </>}
      {!owner && tab === 'inbox' && <InboxSetup onOwned={handleInboxOwned} />}
      {owner && tab === 'inbox' && <InboxDashboard
        owner={owner}
        info={inboxInfo}
        items={inboxItems}
        busy={inboxBusy}
        recoveryKey={recoveryKey}
        onNotice={setInboxError}
        onTogglePaused={() => void togglePaused()}
        onDismissRecoveryKey={() => setRecoveryKey('')}
        onDisconnect={disconnectOwnerDevice}
        onItemDeleted={handleInboxItemDeleted}
        onDelete={() => void deleteInbox()}
      />}
      {inboxError && <p className={inboxError.includes('copied') ? 'muted' : 'err'} role="status">{inboxError}</p>}
    </main>
  );
}
