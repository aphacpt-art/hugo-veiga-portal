export default function manifest() {
  return {
    id: '/',
    name: 'Hugo Veiga',
    short_name: 'Hugo Veiga',
    description: 'Catálogos e tabelas de preços das marcas representadas por Hugo Veiga.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#ffffff',
    theme_color: '#1d5fb8',
    lang: 'pt-PT',
    dir: 'ltr',
    categories: ['business', 'shopping'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
