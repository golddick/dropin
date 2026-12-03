import type { Metadata, Viewport } from 'next';
import './globals.css';
import Register from './register';

export const metadata: Metadata = {
  title: 'DropLink',
  description: 'Send anything to any device.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/droplink-icon.svg', shortcut: '/droplink-icon.svg' },
};
export const viewport: Viewport = { themeColor: '#C62828' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}<Register /></body></html>);
}
