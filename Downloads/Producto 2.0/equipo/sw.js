/* Service worker SOLO para /equipo/ (la página de Equipo; cada
   automatización sigue teniendo su propio sw.js). Ver general/sw.js para
   la explicación completa del patrón. */
const CACHE_NAME = 'comfama-equipo-v1';

const PRECACHE_URLS = [
  'equipo.html',
  'equipo.css',
  'equipo.js',
  '../shared/header.css',
  '../shared/tour.css',
  '../shared/tour.js',
  '../shared/page-transition.js',
  '../Logo Comfama/Logo.webp',
  '../Fotos Integrantes/Dibujos/1.png',
  '../Fotos Integrantes/Dibujos/2.png',
  '../Fotos Integrantes/Dibujos/3.png',
  '../Fotos Integrantes/Dibujos/4.png',
  '../Fotos Integrantes/Dibujos/5.png',
  '../Fotos Integrantes/Dibujos/6.png',
  '../Fotos Integrantes/Dibujos/7.png',
  '../Fotos Integrantes/Dibujos/8.png',
  '../Fotos Integrantes/Dibujos/9.png',
  'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;1,500;1,600&family=Manrope:wght@400;500;600;700;800&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)));
    self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    const networkFetch = fetch(event.request).then((response) => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
      }
      return response;
    }).catch(() => null);

    if (cached) {
      event.waitUntil(networkFetch);
      return cached;
    }
    return (await networkFetch) || Response.error();
  })());
});
