/* N109 · 彻字卡 —— Service Worker（原生离线缓存） */
const CACHE_NAME = 'n109-chezika-v1.1.0';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './cards.js',
  './manifest.webmanifest',
  './assets/qinche-avatar.jpg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './assets/stickers/hug.png',
  './assets/stickers/cuddle.png',
  './assets/stickers/kiss.png',
  './assets/stickers/miss.png',
  './assets/stickers/stare.png',
  './assets/stickers/goodnight.png',
  './assets/stickers/pat.png',
  './assets/stickers/angry.png',
  './assets/stickers/sulk.png',
  './assets/stickers/smirk.png',
  './assets/stickers/ok.png',
  './assets/stickers/ignore.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (key) {
          if (key.indexOf('n109-chezika-') === 0 && key !== CACHE_NAME) return caches.delete(key);
          return null;
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (err) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (cached) {
      const network = fetch(request).then(function (response) {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      }).catch(function () { return null; });

      if (cached) {
        network.catch(function () {});
        return cached;
      }
      return network.then(function (response) {
        if (response) return response;
        if (request.mode === 'navigate') {
          return caches.match('./index.html').then(function (fallback) {
            return fallback || new Response('离线了，暂时打不开这个页面。', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' }
            });
          });
        }
        return new Response('离线了，暂时没有缓存到这项内容。', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      });
    })
  );
});
