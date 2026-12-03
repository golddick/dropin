'use client';
import { useEffect, useState } from 'react';

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

export default function InstallButton() {
  const [promptEvent, setPromptEvent] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPrompt);
    };
    const onInstalled = () => {
      setInstalled(true);
      setShowHelp(false);
      setPromptEvent(null);
    };

    if (window.matchMedia('(display-mode: standalone)').matches) setInstalled(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) return null;

  async function install() {
    if (!promptEvent) {
      setShowHelp(true);
      return;
    }
    const currentPrompt = promptEvent;
    setPromptEvent(null);
    try {
      await currentPrompt.prompt();
      const choice = await currentPrompt.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
      else setShowHelp(true);
    } catch {
      setShowHelp(true);
    }
  }

  return (
    <div className="install-control">
      {showHelp && <div className="install-help" role="status">
        <button className="install-help-close" onClick={() => setShowHelp(false)} aria-label="Close install instructions">×</button>
        {/* <strong>Install</strong> */}
        <p>On a PC, use the install icon in Chrome or Edge's address bar, or choose Install app from the browser menu. On iPhone or iPad, use Share, then Add to Home Screen.</p>
      </div>}
      <button className="install-button" onClick={install} aria-label="Install DropLink" aria-expanded={showHelp}>
        <span aria-hidden="true">↓</span> Install 
      </button>
    </div>
  );
}