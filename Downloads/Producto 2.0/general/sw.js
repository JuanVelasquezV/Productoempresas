/* Service worker SOLO para /general/. Su "scope" es esta carpeta, así que
   únicamente controla general.html (y sus recursos), sin afectar el resto
   del sitio. Precarga todo lo que usa esta página para que, después de la
   primera visita con internet, vuelva a abrir sin conexión. */
const CACHE_NAME = 'comfama-general-v1';

const PRECACHE_URLS = [
  'general.html',
  'general.css',
  'general.js',
  '../shared/header.css',
  '../shared/tour.css',
  '../shared/tour.js',
  '../shared/page-transition.js',
  '../Logo Comfama/Logo.webp',
  '../Fotos Integrantes/Claudia Montoya.png',
  '../Fotos Integrantes/Cristian Chaves.png',
  '../Fotos Integrantes/Diego Echeverry.png',
  '../Fotos Integrantes/Mariana Gonzales.png',
  '../Fotos Integrantes/Caterin Castrillon.png',
  '../Fotos Integrantes/Maria Adelaida Gallo.png',
  '../Fotos Integrantes/Juan Velasquez.png',
  '../Fotos Integrantes/Maria Clara Gomez.png',
  '../Fotos Integrantes/Estefania Osorio.png',
  '../Fotos Integrantes/Lina Buritica.png',
  'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;1,500;1,600&family=Manrope:wght@400;500;600;700;800&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    /* allSettled: si un recurso externo falla al precargar, no debe tumbar
       la instalación completa del service worker. */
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

/* Cache-first con actualización en segundo plano: responde rápido (y
   funciona offline) desde caché, y de paso refresca esa entrada si hay
   internet, para que la próxima visita ya tenga la versión más reciente. */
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
