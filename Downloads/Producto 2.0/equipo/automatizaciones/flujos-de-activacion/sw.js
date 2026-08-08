/* Service worker SOLO para /equipo/automatizaciones/flujos-de-activacion/.
   Ver general/sw.js para la explicación completa del patrón. */
const CACHE_NAME = 'comfama-flujos-activacion-v1';

const PRECACHE_URLS = [
  'flujos-de-activacion.html',
  'flujos-de-activacion.css',
  'flujos-de-activacion.js',
  '../../../shared/header.css',
  '../../../shared/tour.css',
  '../../../shared/tour.js',
  '../../../shared/page-transition.js',
  '../../../shared/fit-to-viewport.js',
  '../../../Logo Comfama/Logo.webp',
  'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;1,500;1,600&family=Manrope:wght@400;500;600;700;800&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'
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

/* El código de la página (html/js/css) va PRIMERO a la red y solo usa el
   caché sin conexión: con la estrategia anterior (caché primero, red en
   segundo plano) los arreglos publicados tardaban dos recargas en verse y
   parecía que "no funcionaban". Las imágenes y fuentes siguen sirviéndose
   del caché primero, que ahí sí conviene por peso. */
function isCodeRequest(request){
  const url = new URL(request.url);
  return request.mode === 'navigate' || /\.(html|js|css)$/.test(url.pathname);
}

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

    if (isCodeRequest(event.request)) {
      return (await networkFetch) || cached || Response.error();
    }

    if (cached) {
      event.waitUntil(networkFetch);
      return cached;
    }
    return (await networkFetch) || Response.error();
  })());
});
