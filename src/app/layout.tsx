import type { Metadata, Viewport } from 'next';
import './globals.css';
import Register from './register';

export const metadata: Metadata = {
  title: 'dropin',
  description: 'Send anything to any device.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/dropin-icon.svg',
    shortcut: '/dropin-icon.svg',
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};
export const viewport: Viewport = { themeColor: '#C62828' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}<Register /></body></html>);
}
