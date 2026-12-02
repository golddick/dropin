'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import { call, clearCreds, getName, joinSession, loadCreds, saveCreds, setName, type Creds, type State } from '../../../lib/client';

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
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setCreds(loadCreds(code)); setN(getName()); setReady(true); }, [code]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { QRCode.toDataURL(`${location.origin}/s/${code}`, { margin: 1, width: 220 }).then(setQr); }, [code]);

  const poll = useCallback(async () => {
    if (!creds) return;
    const r = await call(creds, '/items');
    if (r.status === 404 || r.status === 410) return setEnded(true);
    if (r.status === 401) { clearCreds(code); return setCreds(null); }
    if (r.ok) setState(await r.json());
  }, [creds, code]);
  useEffect(() => { if (!creds) return; poll(); const t = setInterval(poll, 2000); return () => clearInterval(t); }, [creds, poll]);

  const sendText = useCallback(async (t: string) => {
    if (!creds || !t.trim()) return;
    const r = await call(creds, '/items', { method: 'POST', body: JSON.stringify({ text: t }) });
    setMsg(r.ok ? '' : (await r.json()).error); setText(''); poll();
  }, [creds, poll]);

  const sendFile = useCallback(async (f: File) => {
    if (!creds) return;
    setMsg(`Sending ${f.name}...`);
    const fd = new FormData(); fd.append('file', f);
    const r = await call(creds, '/files', { method: 'POST', body: fd });
    setMsg(r.ok ? '' : (await r.json()).error); poll();
  }, [creds, poll]);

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
    try { setName(name); const c = await joinSession(code, name); saveCreds(c); setCreds(c); setMsg(''); }
    catch (e) { setMsg((e as Error).message); }
  }

  if (!ready) return null;
  if (ended) return (
    <main className="wrap"><h1>Session ended</h1>
      <p className="muted">The code no longer works and the files were cleared.</p>
      <button className="primary" onClick={() => router.push('/app')}>Start a new session</button></main>
  );
  if (!creds) return (
    <main className="wrap"><h1>Join {code}</h1>
      <div className="card"><label htmlFor="n">This device name</label>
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
        <div className="card">
          <label htmlFor="t">Send text</label>
          <textarea id="t" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          <button disabled={!text.trim()} onClick={() => sendText(text)}>Send text</button>
        </div>
      </>)}
      {msg && <p className="err" role="alert">{msg}</p>}
      {state?.items.slice().reverse().map((it) => (
        <div className="item" key={it.id}>
          <div className="t"><strong>{it.kind === 'file' ? it.fileName : it.from === state.you ? 'Text you sent' : 'Text received'}</strong>
            <div className="muted">{it.kind === 'file' ? `${size(it.fileSize)}, ${it.from === state.you ? 'sent' : 'received'}` : it.text}</div></div>
          {it.kind === 'file'
            ? <a className="btn" href={it.fileUrl ?? '#'} download={it.fileName ?? undefined} target="_blank" rel="noreferrer">Download</a>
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
