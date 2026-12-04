'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

type InboxStatus = { name: string; paused: boolean; filesEnabled: boolean; maxFileBytes: number };

export default function SendToInbox() {
  const { name: rawName } = useParams<{ name: string }>();
  const name = rawName;
  const [inbox, setInbox] = useState<InboxStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [senderName, setSenderName] = useState('');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/inbox/${encodeURIComponent(name)}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? 'Inbox not found.');
        setInbox(result);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError((reason as Error).message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [name]);

  async function send() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      let response: Response;
      if (file) {
        const formData = new FormData();
        formData.append('file', file, file.name);
        formData.append('senderName', senderName);
        response = await fetch(`/api/inbox/${encodeURIComponent(name)}/files`, { method: 'POST', body: formData });
      } else {
        response = await fetch(`/api/inbox/${encodeURIComponent(name)}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, senderName }),
        });
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Could not send to inbox.');
      setText('');
      setFile(null);
      setMessage('Sent. You can close this page.');
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wrap">
      <h1>Send to {name}</h1>
      {loading && <p className="muted">Checking inbox…</p>}
      {error && <p className="err" role="alert">{error}</p>}
      {inbox && <>
        <p className="muted">{inbox.paused ? 'This inbox is temporarily not accepting items.' : 'Send a message or file to this inbox.'}</p>
        {!inbox.paused && <div className="card">
          <label htmlFor="sender-name">Your name (optional)</label>
          <input id="sender-name" value={senderName} maxLength={40} onChange={(event) => setSenderName(event.target.value)} placeholder="A visitor" />
          <label htmlFor="message">Message</label>
          <textarea id="message" rows={4} value={text} disabled={Boolean(file)} onChange={(event) => setText(event.target.value)} maxLength={20000} />
          <label htmlFor="file">Or choose one file{inbox.filesEnabled ? ` (up to ${Math.floor(inbox.maxFileBytes / 1024 / 1024)} MB)` : ''}</label>
          <input key={file?.name ?? 'empty'} id="file" type="file" disabled={Boolean(text.trim()) || !inbox.filesEnabled} onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          {!inbox.filesEnabled && <p className="muted">File receiving isn’t configured for this service yet. You can still send a message.</p>}
          {file && <p className="muted">Selected: {file.name}</p>}
          <button className="primary" disabled={busy || (!text.trim() && !file)} onClick={() => void send()}>
            {busy ? 'Sending…' : 'Send to inbox'}
          </button>
          {message && <p className="muted" role="status">{message}</p>}
        </div>}
      </>}
    </main>
  );
}
