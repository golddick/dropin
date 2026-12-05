type Props = {
  startName: string;
  joinName: string;
  code: string;
  busy: boolean;
  inboxLookupBusy: boolean;
  error: string;
  onStartNameChange: (name: string) => void;
  onJoinNameChange: (name: string) => void;
  onCodeChange: (code: string) => void;
  onStart: () => void;
  onJoin: () => void;
  onFindInbox: () => void;
};

export default function LiveSessionActions({
  startName,
  joinName,
  code,
  busy,
  inboxLookupBusy,
  error,
  onStartNameChange,
  onJoinNameChange,
  onCodeChange,
  onStart,
  onJoin,
  onFindInbox,
}: Props) {
  return (
    <div className="session-grid">
      <section className="card">
        <strong>Start a live session</strong>
        {/* <p className="muted">Pair instantly with another device using a QR code or session code.</p> */}
        <label htmlFor="session-name">Name (optional)</label>
        <div className="session-actions">
          <input id="session-code" className="code" value={startName} placeholder="Name Session" onChange={(event) => onStartNameChange(event.target.value)} />
          <button className="primary" disabled={busy} onClick={onStart}>
            {busy ? 'Starting…' : 'Start'}
          </button>
        </div>
      </section>
      <section className="card">
        <strong>Join a session or send to an inbox</strong>
        {/* <p className="muted">Enter a session code to join, or an inbox name to send a file or message.</p> */}
        <label htmlFor="session-code">Session code or inbox name</label>
        <div className="session-actions">
          <input id="session-code" className="code" value={code} onChange={(event) => onCodeChange(event.target.value)} placeholder="tiger-blue-42 or mac" />
        {/* <details className="join-name">
          <summary>Name (optional)</summary>
          <input id="join-name" value={joinName} onChange={(event) => onJoinNameChange(event.target.value)} placeholder="This device" />
        </details> */}
        <div className="destination-actions">
          <button disabled={busy || inboxLookupBusy || !code.trim()} onClick={onJoin}>
            {busy ? 'Joining…' : 'Join '}
          </button>
          <button className="primary" disabled={busy || inboxLookupBusy || !code.trim()} onClick={onFindInbox}>
            {inboxLookupBusy ? 'Finding…' : 'Find inbox'}
          </button>
        </div>
        </div>
      </section>
      {error && <p className="err session-error" role="alert">{error}</p>}
    </div>
  );
}
