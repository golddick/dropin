'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { inboxRequest, type InboxCredentials, type InboxInfo, type InboxItem } from '../../../lib/inbox-client';

type Props = {
  owner: InboxCredentials;
  info: InboxInfo | null;
  items: InboxItem[];
  busy: boolean;
  recoveryKey: string;
  onNotice: (message: string) => void;
  onTogglePaused: () => void;
  onDismissRecoveryKey: () => void;
  onDisconnect: () => void;
  onItemDeleted: (itemId: string, wasUnread: boolean) => void;
  onDelete: () => void;
};

export default function InboxDashboard({
  owner,
  info,
  items,
  busy,
  recoveryKey,
  onNotice,
  onTogglePaused,
  onDismissRecoveryKey,
  onDisconnect,
  onItemDeleted,
  onDelete,
}: Props) {
  const [shareQr, setShareQr] = useState('');
  const [shareLink, setShareLink] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<string | null>(null);
  const qrDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const link = `${location.origin}/to/${encodeURIComponent(owner.name)}`;
    setShareLink(link);
    QRCode.toDataURL(link, { margin: 1, width: 220 })
      .then(setShareQr)
      .catch(() => {
        setShareQr('');
        onNotice('Could not generate the inbox QR code.');
      });
  }, [owner.name, onNotice]);

  useEffect(() => {
    const dialog = qrDialog.current;
    if (!dialog) return;
    if (qrOpen && !dialog.open) dialog.showModal();
    if (!qrOpen && dialog.open) dialog.close();
  }, [qrOpen]);

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      onNotice(`${label} copied.`);
    } catch {
      onNotice(`Could not access the clipboard. Copy the ${label.toLowerCase()} manually.`);
    }
  }

  async function deleteItem(item: InboxItem) {
    setDeletingItem(item.id);
    try {
      const response = await inboxRequest(
        `/api/inbox/items/${encodeURIComponent(item.id)}`,
        owner.ownerToken,
        { method: 'DELETE' },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Could not delete inbox item.');
      onItemDeleted(item.id, !item.readAt);
    } catch (reason) {
      onNotice((reason as Error).message);
    } finally {
      setDeletingItem(null);
    }
  }

  async function download(item: InboxItem) {
    try {
      const response = await inboxRequest(
        `/api/inbox/items/${encodeURIComponent(item.id)}/download`,
        owner.ownerToken,
      );
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error ?? 'Could not download file.');
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = item.fileName ?? 'download';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (reason) {
      onNotice((reason as Error).message);
    }
  }

  function downloadQr() {
    if (!shareQr) return;
    const anchor = document.createElement('a');
    anchor.href = shareQr;
    anchor.download = `${owner.name}-inbox-qr.png`;
    anchor.click();
  }

  function formatTime(value: string) {
    const created = new Date(value);
    const elapsed = Math.max(0, Date.now() - created.getTime());
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const createdDay = new Date(created);
    createdDay.setHours(0, 0, 0, 0);
    const dayDifference = Math.floor((today.getTime() - createdDay.getTime()) / (24 * 60 * 60_000));
    if (dayDifference === 1) return 'Yesterday';
    if (dayDifference > 1) return created.toLocaleDateString();
    if (elapsed < 60_000) return 'Just now';
    if (elapsed < 60 * 60_000) return `${Math.floor(elapsed / 60_000)} min ago`;
    return `${Math.floor(elapsed / (60 * 60_000))} hr ago`;
  }

  function formatExpiry(value: string) {
    const remaining = Math.max(0, new Date(value).getTime() + 24 * 60 * 60_000 - Date.now());
    const hours = Math.floor(remaining / (60 * 60_000));
    const minutes = Math.floor((remaining % (60 * 60_000)) / 60_000);
    return `Deleted in ${hours}h ${minutes}m`;
  }

  return (
    <section className="inbox-dashboard">
      <header className="inbox-dashboard-header">
        <div>
          <h1>{owner.name}</h1>
          <p className="muted">
            {info?.paused ? 'Receiving is paused.' : 'Ready to receive, even when offline.'}
            {' '}Your link: <span className="inbox-short-link">/to/{owner.name}</span>
          </p>
        </div>
        <div className="inbox-share-actions">
          <button
            className="qr-button"
            aria-label={`Show QR code for ${owner.name}`}
            title="Show QR code"
            disabled={!shareQr}
            onClick={() => setQrOpen(true)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM19 14v2M14 19h2M19 18v3M17 21h2" />
            </svg>
          </button>
          <button onClick={() => void copy(shareLink, 'Inbox link')}>Copy link</button>
          <button disabled={busy || !info} onClick={onTogglePaused}>
            {info?.paused ? 'Resume receiving' : 'Pause receiving'}
          </button>
        </div>
      </header>

      <div className="inbox-content-grid">
        <section className="inbox-messages">
          <div className="inbox-section-title">
            <h2>Messages</h2>
            {info?.unreadCount ? <strong>{info.unreadCount} new</strong> : null}
          </div>
          {items.length === 0
            ? <div className="inbox-empty card">
              <p className="muted">No messages or files yet. Share your inbox link to receive something.</p>
            </div>
            : items.slice().reverse().map((item) => (
              <article className={`inbox-message-card${!item.readAt ? ' unread' : ''}`} key={item.id}>
                <div className="inbox-message-heading">
                  <strong>{item.kind === 'file' ? item.fileName : `From ${item.senderName || 'a visitor'}`}</strong>
                  <time dateTime={item.createdAt}>{formatTime(item.createdAt)}</time>
                </div>
                {item.kind === 'file'
                  ? <p className="muted">
                    {`${(item.fileSize ?? 0) >= 1024 * 1024
                      ? `${((item.fileSize ?? 0) / (1024 * 1024)).toFixed(1)} MB`
                      : `${Math.ceil((item.fileSize ?? 0) / 1024)} KB`}, from ${item.senderName || 'a visitor'}`}
                  </p>
                  : <p className="inbox-message-text">{item.text}</p>}
                <p className="muted inbox-expiry">{formatExpiry(item.createdAt)}</p>
                {!item.readAt && <span className="inbox-unread-label">Unread</span>}
                <div className="inbox-item-actions">
                  {item.kind === 'file'
                    ? <button className="primary" onClick={() => void download(item)}>Download</button>
                    : <button onClick={() => void copy(item.text ?? '', 'Message')}>Copy</button>}
                  <button
                    className="danger"
                    disabled={deletingItem === item.id}
                    onClick={() => void deleteItem(item)}
                  >
                    {deletingItem === item.id ? 'Deleting…' : 'Delete'}
                  </button>
                </div>
              </article>
            ))}
        </section>

        <aside className="inbox-sidebar">
          <section className="card inbox-side-card">
            <h2>Inbox settings</h2>
            <button disabled={Boolean(recoveryKey)} onClick={onDisconnect}>Disconnect this device</button>
            {recoveryKey && <p className="muted">Save and dismiss the recovery key before disconnecting this device.</p>}
            {!confirmDelete
              ? <button className="danger" onClick={() => setConfirmDelete(true)}>Delete my inbox</button>
              : <>
                <p className="err">This permanently deletes all inbox items and files and frees the name for someone else.</p>
                <button className="danger" disabled={busy} onClick={onDelete}>{busy ? 'Deleting…' : 'Confirm delete my inbox'}</button>
                <button disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button>
              </>}
          </section>
          <section className="card inbox-side-card">
            <h2>Good to know</h2>
            <p className="muted">Messages and files are deleted after 24 hours. An inbox holds up to 50 items.</p>
          </section>
          {recoveryKey && <section className="card inbox-side-card recovery-key-card">
            <strong>Save your recovery key now</strong>
            <p className="err">This key is shown once. Save it somewhere secure; it is needed to reclaim your inbox on a new device.</p>
            <code>{recoveryKey}</code>
            <button onClick={() => void copy(recoveryKey, 'Recovery key')}>Copy recovery key</button>
            <button onClick={onDismissRecoveryKey}>I’ve saved it</button>
          </section>}
        </aside>
      </div>

      <dialog
        ref={qrDialog}
        className="inbox-qr-dialog"
        aria-labelledby="inbox-qr-title"
        onClose={() => setQrOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setQrOpen(false);
        }}
      >
        <div className="inbox-qr-dialog-header">
          <h2 id="inbox-qr-title">Scan to send to {owner.name}</h2>
          <button className="qr-close" aria-label="Close QR code dialog" onClick={() => setQrOpen(false)}>×</button>
        </div>
        {shareQr
          ? <img className="inbox-qr-image" src={shareQr} width={220} height={220} alt={`QR code linking to ${shareLink}`} />
          : <p className="muted" role="status">Generating QR code…</p>}
        <p className="inbox-qr-link">/to/{owner.name}</p>
        <p className="muted inbox-qr-help">Anyone who scans this can send you a message or file.</p>
        <div className="inbox-qr-actions">
          <button onClick={() => void copy(shareLink, 'Inbox link')}>Copy link</button>
          <button className="primary" disabled={!shareQr} onClick={downloadQr}>Download QR</button>
        </div>
      </dialog>
    </section>
  );
}
