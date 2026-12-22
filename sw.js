
const CACHE = 'hall-of-legends-v26-watchdog-recovery';

const FILES = [
  './',
  './index.html',
  './style.css',
  './script.js',
  './game-marquee.js',
  './game-logo-map.json',
  './iscored-game-scoring.json',
  './iscored-game-tags.json',
  './achievement-showcase.js?v=trivia-live-20261222',
  './daily-retro-trivia.css?v=trivia-nav-20261222',
  './daily-retro-trivia.js?v=trivia-nav-20261222',
  './trivia-permanent-awards.js?v=20261222',
  './trivia-attract.js?v=guess-20261222',
  './birthday-spotlight.js?v=birthday-week-20261222',
  './birthday-spotlight.css?v=birthday-week-20261222',
  './attract-mode.js?v=birthday-20261222',
  './attract-visuals.css?v=trivia-guess-20261222',
  './manifest.webmanifest',
  './assets/arcade-logo.png',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.allSettled(FILES.map(file => cache.add(file)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(key =>
          key.startsWith('hall-of-legends-') &&
          key !== CACHE
        )
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (
    url.origin !== self.location.origin ||
    !url.pathname.startsWith('/big-daddys-arcade/')
  ) return;

  // Leave OneSignal's worker files alone.
  if (/\/OneSignalSDK(?:Updater)?Worker\.js$/.test(url.pathname)) {
    return;
  }

  // Explicit live-only operator diagnostics must not silently use offline data.
  if (request.cache === 'no-store' && /\/(?:refresh-health|daily-champion|thursday-challenge|monthly-challenge-live|monthly-challenge-control|holiday-notification-state|thursday-notification-state|friday-champion-notification-state|verified-challenge-awards)\.json$/.test(url.pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);

    try {
      const response = await fetch(request);

      if (response.ok && response.type === 'basic') {
        await cache.put(request, response.clone());
      }

      return response;
    } catch (error) {
      const cached = await caches.match(request);
      if (cached) return cached;

      if (request.mode === 'navigate') {
        const fallback = await cache.match('./index.html');
        if (fallback) return fallback;
      }

      throw error;
    }
  })());
});
