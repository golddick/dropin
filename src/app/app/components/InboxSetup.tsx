'use client';

import { useEffect, useState } from 'react';
import {
  normalizeInboxName,
  saveInboxCredentials,
  type InboxCredentials,
} from '../../../lib/inbox-client';

type Props = {
  onOwned: (credentials: InboxCredentials, recoveryKey: string, storageWarning: string) => void;
};

type SetupMode = 'closed' | 'claim' | 'recover';
type Availability = 'idle' | 'checking' | 'available' | 'unavailable' | 'invalid';

export default function InboxSetup({ onOwned }: Props) {
  const [mode, setMode] = useState<SetupMode>('closed');
  const [nameInput, setNameInput] = useState('');
  const [availability, setAvailability] = useState<Availability>('idle');
  const [availabilityMessage, setAvailabilityMessage] = useState('');
  const [recoveryName, setRecoveryName] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const name = normalizeInboxName(nameInput);
    if (!nameInput) {
      setAvailability('idle');
      setAvailabilityMessage('');
      return;
    }
    if (name.length < 3 || name.length > 24 || name.startsWith('-') || name.endsWith('-')) {
      setAvailability('invalid');
      setAvailabilityMessage('Use 3 to 24 lowercase letters, numbers, or hyphens; no leading or trailing hyphen.');
      return;
    }

    setAvailability('checking');
    setAvailabilityMessage('Checking availability…');
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/inbox/available?name=${encodeURIComponent(name)}`, { signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? 'Could not check name availability.');
        setAvailability(result.available ? 'available' : 'unavailable');
        setAvailabilityMessage(result.available ? 'This name is available.' : result.error);
      } catch (reason) {
        if (!controller.signal.aborted) {
          setAvailability('invalid');
          setAvailabilityMessage((reason as Error).message || 'Could not check name availability.');
        }
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [nameInput]);

  async function finishOwnership(response: Response) {
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 409) {
        setAvailability('unavailable');
        setAvailabilityMessage('That name is already taken. Please choose a different device name.');
      }
      throw new Error(result.error ?? 'Could not claim this inbox.');
    }

    const credentials = { name: result.name as string, ownerToken: result.ownerToken as string };
    let storageWarning = '';
    try {
      saveInboxCredentials(credentials);
    } catch {
      storageWarning = 'This browser could not save owner access. Save the recovery key below before leaving this page.';
    }
    onOwned(credentials, result.recoveryKey as string, storageWarning);
  }

  async function claimInbox() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: normalizeInboxName(nameInput) }),
      });
      await finishOwnership(response);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function reclaimInbox() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/inbox', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: normalizeInboxName(recoveryName),
          recoveryKey: recoveryKey.trim(),
        }),
      });
      await finishOwnership(response);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function openMode(nextMode: SetupMode) {
    setMode(nextMode);
    setError('');
  }

  return (
    <section className={`card inbox-setup-card ${mode !== 'closed' ? 'is-open' : ''}`}>
      <div className="inbox-setup-copy">
        <strong>Get my inbox</strong>
        <p className="muted">Pick a name like <strong>mac</strong>. Anyone can then send you messages and files at <strong>/to/mac</strong>, even when you are not online. Optional.</p>
      </div>
      {mode === 'closed' && <>
        <div className="inbox-setup-actions">
          <button className="primary" onClick={() => openMode('claim')}>Get my inbox</button>
          <button onClick={() => openMode('recover')}>Reclaim an inbox</button>
        </div>
      </>}
      {mode === 'claim' && <>
        <label htmlFor="inbox-name">Choose your device name</label>
        <input
          id="inbox-name"
          autoComplete="off"
          value={nameInput}
          onChange={(event) => { setNameInput(event.target.value); setError(''); }}
          placeholder="my-phone"
        />
        <p className="muted">Your name: <strong>{normalizeInboxName(nameInput) || '—'}</strong></p>
        {availabilityMessage && (
          <p className={availability === 'unavailable' || availability === 'invalid' ? 'err' : 'muted'} role="status">
            {availabilityMessage}
          </p>
        )}
        {availability === 'available' && <>
          <p className="err">This name can’t be changed later. Choose carefully.</p>
          <button className="primary" disabled={busy} onClick={() => void claimInbox()}>
            {busy ? 'Claiming…' : `Claim ${normalizeInboxName(nameInput)}`}
          </button>
        </>}
        <button disabled={busy} onClick={() => openMode('closed')}>Cancel</button>
      </>}
      {mode === 'recover' && <>
        <label htmlFor="recovery-name">Inbox name</label>
        <input
          id="recovery-name"
          autoComplete="username"
          value={recoveryName}
          onChange={(event) => setRecoveryName(event.target.value)}
        />
        <label htmlFor="recovery-key">Recovery key</label>
        <input
          id="recovery-key"
          autoComplete="off"
          value={recoveryKey}
          onChange={(event) => setRecoveryKey(event.target.value)}
        />
        <button className="primary" disabled={busy || !recoveryName || !recoveryKey} onClick={() => void reclaimInbox()}>
          {busy ? 'Reclaiming…' : 'Reclaim inbox'}
        </button>
        <button disabled={busy} onClick={() => openMode('closed')}>Cancel</button>
      </>}
      {error && <p className="err" role="alert">{error}</p>}
    </section>
  );
}
