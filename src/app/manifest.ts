import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'DropLink', short_name: 'DropLink', start_url: '/app', display: 'standalone',
    background_color: '#F6F7F4', theme_color: '#C62828',
    icons: [{ src: '/droplink-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
    share_target: { action: '/app', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
  };
}
