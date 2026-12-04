'use client';
import { useEffect, useState } from 'react';

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

export default function InstallButton() {
  const [promptEvent, setPromptEvent] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPrompt);
      setStatus('');
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
      setStatus('');
    };

    if (window.matchMedia('(display-mode: standalone)').matches) setInstalled(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (!promptEvent || installing) return;
    const currentPrompt = promptEvent;
    setInstalling(true);
    setStatus('');
    try {
      await currentPrompt.prompt();
      const choice = await currentPrompt.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
      else setStatus('Installation was cancelled.');
    } catch {
      setStatus('Could not open the install prompt. Please try again later.');
    } finally {
      setInstalling(false);
      setPromptEvent(null);
    }
  }

  if (installed) return null;

  if (!promptEvent) {
    if (!status) return null;
    return (
      <div className="install-control">
        <p className="install-status" role="status">{status}</p>
      </div>
    );
  }

  return (
    <div className="install-control">
      <button className="install-button" onClick={install} disabled={installing} aria-label="Install dropin">
        <span aria-hidden="true">↓</span> {installing ? 'Installing…' : 'Install'}
      </button>
    </div>
  );
}