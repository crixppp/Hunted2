const CACHE_PREFIX = `hunted2:${self.registration.scope}:`;
const CACHE_NAME = `${CACHE_PREFIX}v2.1.0`;
const urls = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'engine.js',
  'setup.js',
  'haptics.js',
  'vendor/qrcode-generator.js',
  'audio.js',
  'manifest.webmanifest',
  'assets/icon.svg',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/fonts.css',
  'assets/display.ttf',
  'assets/sans.ttf',
  'assets/sans-medium.ttf',
  'assets/sans-semibold.ttf',
  'assets/mono.ttf',
].map((path) => new URL(path, self.registration.scope).href);
self.addEventListener('install', (event) => {
  // A newly installed kit must bypass the browser's still-fresh HTTP cache.
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(urls.map((url) => new Request(url, { cache: 'reload' })))),
  );
});
self.addEventListener('message', (event) => {
  if (event.data?.type === 'ACTIVATE_UPDATE') self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      if (event.request.mode === 'navigate') {
        const path = new URL(url);
        path.search = '';
        path.hash = '';
        if (
          path.href === self.registration.scope ||
          path.href === new URL('index.html', self.registration.scope).href
        )
          return (
            (await cache.match(new URL('index.html', self.registration.scope).href)) ||
            fetch(event.request)
          );
      }
      return (await cache.match(event.request)) || fetch(event.request);
    })(),
  );
});
