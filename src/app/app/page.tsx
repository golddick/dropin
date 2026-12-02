'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSession, getName, joinSession, saveCreds, setName } from '../../lib/client';

export default function Home() {
  const router = useRouter();
  const [name, setN] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setN(getName()), []);

  async function go(fn: () => Promise<{ code: string; deviceId: string; token: string }>) {
    setBusy(true); setErr('');
    try { setName(name); const c = await fn(); saveCreds(c); router.push(`/s/${c.code}`); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <main className="wrap">
      <h1>Send anything to any device.</h1>
      <p className="muted">Pair in seconds. Files wait up to 24 hours, then they are deleted.</p>
      <div className="card">
        <label htmlFor="n">This device name</label>
        <input id="n" value={name} onChange={(e) => setN(e.target.value)} placeholder="Gold's iPhone" />
        <button className="primary" disabled={busy} onClick={() => go(() => createSession(name))}>Show my code</button>
      </div>
      <div className="card">
        <label htmlFor="c">Enter a code</label>
        <input id="c" className="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="tiger-blue-42" />
        <button disabled={busy || !code.trim()} onClick={() => go(() => joinSession(code, name))}>Join session</button>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
    </main>
  );
}
