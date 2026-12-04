type Props = {
  active: 'live' | 'inbox';
  onSelectLive: () => void;
  onSelectInbox: () => void;
};

export default function HomeTabs({ active, onSelectLive, onSelectInbox }: Props) {
  return (
    <div className="app-tabs" role="tablist" aria-label="Dropin">
      <button className={active === 'live' ? 'active' : ''} role="tab" aria-selected={active === 'live'} onClick={onSelectLive}>Live sessions</button>
      <button className={active === 'inbox' ? 'active' : ''} role="tab" aria-selected={active === 'inbox'} onClick={onSelectInbox}>Inbox</button>
    </div>
  );
}
