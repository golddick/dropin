'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import { call, clearCreds, joinSession, loadCreds, saveCreds, uploadFile, type Creds, type State } from '../../../lib/client';
import { listOutbox, queueFile, queueText, removeQueued, requestOutboxSync, retryQueued, type OutboxSummary } from '../../../lib/offline-queue';

const fmt = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const size = (n: number | null) => (n == null ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);

export default function Session() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const [creds, setCreds] = useState<Creds | null>(null);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<State | null>(null);
  const [ended, setEnded] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [text, setText] = useState('');
  const [name, setN] = useState('');
  const [msg, setMsg] = useState('');
  const [over, setOver] = useState(false);
  const [qr, setQr] = useState('');
  const [online, setOnline] = useState(true);
  const [outbox, setOutbox] = useState<OutboxSummary[]>([]);
  const [fileProgress, setFileProgress] = useState<{ name: string; value: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setCreds(loadCreds(code)); setN('This device'); setReady(true); }, [code]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { QRCode.toDataURL(`${location.origin}/s/${code}`, { margin: 1, width: 220 }).then(setQr); }, [code]);

  const refreshOutbox = useCallback(async () => {
    if (!creds) return setOutbox([]);
    try { setOutbox(await listOutbox(creds.code)); } catch { setOutbox([]); }
  }, [creds]);
  useEffect(() => {
    const updateOnline = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) void requestOutboxSync();
    };
    updateOnline();
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);
  useEffect(() => { void refreshOutbox(); }, [refreshOutbox]);
  const poll = useCallback(async () => {
    if (!creds) return;
    try {
      const r = await call(creds, '/items');
      if (r.status === 404 || r.status === 410) return setEnded(true);
      if (r.status === 401) { clearCreds(code); return setCreds(null); }
      if (r.ok) setState(await r.json());
    } catch { /* Keep the last server state visible while offline. */ }
  }, [creds, code]);
  useEffect(() => { if (!creds) return; poll(); const t = setInterval(poll, 2000); return () => clearInterval(t); }, [creds, poll]);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OUTBOX_UPDATED') { void refreshOutbox(); void poll(); }
    };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
  }, [poll, refreshOutbox]);

  const sendText = useCallback(async (t: string) => {
    if (!creds || !t.trim()) return;
    const saveOffline = async () => {
      try {
        await queueText(creds, t);
        setText(''); setMsg('Text saved on this device. It will send when you are online.');
        await refreshOutbox(); await requestOutboxSync();
      } catch { setMsg('Could not save this text for offline sending.'); }
    };
    if (!navigator.onLine) return saveOffline();
    try {
      const r = await call(creds, '/items', { method: 'POST', body: JSON.stringify({ text: t }) });
      if (!r.ok) return setMsg((await r.json()).error);
      setMsg(''); setText(''); void poll();
    } catch { await saveOffline(); }
  }, [creds, poll, refreshOutbox]);

  const sendFile = useCallback(async (f: File) => {
    if (!creds) return;
    const saveForLater = async (browserIsOnline: boolean) => {
      try {
        await queueFile(creds, f);
        setMsg(browserIsOnline
          ? `${f.name} could not reach the upload server. It is saved on this device; retry the upload below.`
          : `${f.name} saved on this device. It will upload when you are online.`);
        await refreshOutbox(); await requestOutboxSync();
      } catch { setMsg(`Could not save ${f.name} for offline sending.`); }
    };
    if (!navigator.onLine) return saveForLater(false);
    setMsg('');
    setFileProgress({ name: f.name, value: 0 });
    try {
      const r = await uploadFile(creds, f, (value) => setFileProgress({ name: f.name, value }));
      if (!r.ok) { setMsg((await r.json()).error); return; }
      setMsg(''); void poll();
    } catch { await saveForLater(navigator.onLine); }
    finally { setFileProgress(null); }
  }, [creds, poll, refreshOutbox]);

  async function retryOutboxItem(id: string) {
    await retryQueued(id);
    await refreshOutbox();
    await requestOutboxSync();
  }

  async function downloadFile(item: State['items'][number]) {
    if (!creds) return;
    const newTab = window.open('about:blank', '_blank');
    if (newTab) newTab.opener = null;
    try {
      const response = await call(creds, `/items/${encodeURIComponent(item.id)}/download`);
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        setMsg(result.error ?? 'Could not download this file.');
        newTab?.close();
        return;
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      if (newTab) newTab.location.href = objectUrl;
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = item.fileName ?? 'download';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      setMsg(newTab ? '' : 'Download started. Allow pop-ups to open the file in a new tab too.');
    } catch {
      newTab?.close();
      setMsg('Could not download this file. Check your connection and try again.');
    }
  }

  async function removeOutboxItem(id: string) {
    await removeQueued(id);
    await refreshOutbox();
  }

  const sendClipboard = async () => {
    try { await sendText(await navigator.clipboard.readText()); }
    catch { setMsg('Clipboard access was blocked. Paste into the box instead.'); }
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (document.activeElement instanceof HTMLTextAreaElement) return;
      const f = e.clipboardData?.files[0];
      if (f) sendFile(f); else { const t = e.clipboardData?.getData('text'); if (t) sendText(t); }
    };
    window.addEventListener('paste', onPaste); return () => window.removeEventListener('paste', onPaste);
  }, [sendFile, sendText]);

  async function join() {
    try { const c = await joinSession(code, name.trim() || 'This device'); saveCreds(c); setCreds(c); setMsg(''); }
    catch (e) { setMsg((e as Error).message); }
  }

  if (!ready) return null;
  if (ended) return (
    <main className="wrap ">
      
      <div className="card" style={{ textAlign: 'center' }}>
      <h1>Session ended</h1>
      <p className="muted">The code no longer works and the files were cleared.</p>
      <button className="primary" onClick={() => router.push('/app')}>Start a new session</button>
      </div>

    </main>
  );
  if (!creds) return (
    <main className="wrap"><h1>Join {code}</h1>
      <div className="card"><label htmlFor="n">Name for this session (optional)</label>
        <input id="n" value={name} onChange={(e) => setN(e.target.value)} placeholder="Office PC" />
        <button className="primary" onClick={join}>Join session</button>
        {msg && <p className="err" role="alert">{msg}</p>}</div></main>
  );

  const left = state ? new Date(state.expiresAt).getTime() - now : 0;
  const paired = (state?.devices.length ?? 0) >= 2;
  const others = state?.devices.filter((d) => d.id !== state.you).map((d) => d.name).join(', ');

  return (
    <main className="wrap">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div><h1 style={{ fontSize: 22 }}>{paired ? others : 'Waiting for another device'}</h1>
          <p className="muted">Code {code}</p></div>
        <p className="muted">Ends in <strong style={{ color: 'var(--ink)' }}>{fmt(left)}</strong></p>
      </div>
      {!online && <p className="err" role="status">Offline. Text and files you send will wait on this device until you reconnect.</p>}
      {!paired && (
        <div className="card" style={{ alignItems: 'center' }}>
          {qr && <img src={qr} width={220} height={220} alt="QR code to join this session" />}
          <div className="big">{code}</div>
          <p className="muted">Scan the QR or enter the code on the other device.</p>
        </div>
      )}
      {paired && (<>
        <div className={`drop${over ? ' over' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) sendFile(f); }}>
          <strong>Drop a file here</strong>
          <p className="muted">or paste with Ctrl+V to send an image or text</p>
          <input ref={fileRef} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) sendFile(f); e.target.value = ''; }} />
          <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
            <button onClick={() => fileRef.current?.click()}>Choose file</button>
            <button className="primary" onClick={sendClipboard}>Send clipboard</button>
          </div>
        </div>
        {fileProgress && <div aria-live="polite">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span>Sending {fileProgress.name}</span><span>{fileProgress.value}%</span>
          </div>
          <div className="bar" role="progressbar" aria-label={`Sending ${fileProgress.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={fileProgress.value}>
            <div style={{ width: `${fileProgress.value}%` }} />
          </div>
        </div>}
        <div className="card">
          <label htmlFor="t">Send text</label>
          <textarea id="t" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          <button disabled={!text.trim()} onClick={() => sendText(text)}>Send text</button>
        
        </div>
      </>)}
      {msg && <p className="err" role="alert">{msg}</p>}
      {outbox.length > 0 && <div className="card" aria-live="polite">
        <strong>Waiting to send ({outbox.length})</strong>
        {outbox.map((item) => <div className="item" key={item.id}>
          <div className="t">
            <strong>{item.kind === 'file' ? item.fileName : 'Text message'}</strong>
            <div className="muted">{item.status === 'failed'
              ? item.error
              : online ? 'Saved locally; upload is not yet confirmed.' : 'Saved on this device; waiting for a connection.'}</div>
          </div>
          <button disabled={!online} onClick={() => retryOutboxItem(item.id)}>Retry upload</button>
          <button onClick={() => removeOutboxItem(item.id)} aria-label="Remove queued item">Remove</button>
        </div>)}
      </div>}
      {state?.items.slice().reverse().map((it) => (
        <div className="item" key={it.id}>
          <div className="t"><strong>{it.kind === 'file' ? it.fileName : it.from === state.you ? 'Text you sent' : 'Text received'}</strong>
            <div className="muted">{it.kind === 'file' ? `${size(it.fileSize)}, ${it.from === state.you ? 'sent' : 'received'}` : it.text}</div></div>
          {it.kind === 'file'
            ? <button className="btn" onClick={() => void downloadFile(it)}>Download</button>
            : <button onClick={() => navigator.clipboard.writeText(it.text ?? '')}>Copy</button>}
        </div>
      ))}
      <p className="muted" style={{ fontSize: 13 }}>Files are deleted after 24 hours.</p>
      <div className="row">
        <button onClick={async () => { const r = await call(creds, '/extend', { method: 'POST' }); if (r.ok) poll(); }}>Extend 10 min</button>
        <button className="danger" onClick={async () => { await call(creds, '', { method: 'DELETE' }); setEnded(true); }}>End session</button>
      </div>
    </main>
  );
}
