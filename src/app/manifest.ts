import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'dropin', short_name: 'dropin', start_url: '/app', display: 'standalone',
    background_color: '#F6F7F4', theme_color: '#C62828',
    icons: [
      { src: '/dropin-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/dropin-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/dropin-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
    share_target: { action: '/app', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
  };
}
