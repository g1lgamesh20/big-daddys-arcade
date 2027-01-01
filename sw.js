
const CACHE = 'hall-of-legends-v96-moment-photo-replies';

const FILES = [
  './',
  './index.html',
  './epic-moments.js?v=moment-photo-replies-20270101',
  './epic-moments.css?v=moment-photo-replies-20270101',
  './trophy-unlock.js?v=moments-20261230',
  './trophy-unlock.css?v=trophy-stability-20261229',
  './style.css',
  './style.css?v=trophy-stability-20261229',
  './player-profile-preview.css?v=profile-design-20261223',
  './seasonal-effects.css?v=frame-alignment-20261223',
  './seasonal-effects.js?v=scroll-performance-20261223',
  './arcade-scroll-performance.js?v=scroll-performance-20261223',
  './script.js',
  './guy-night-permanent-awards.js?v=everyday-hero-20261223',
  './player-pass-preview.js?v=moment-photo-replies-20270101',
  './player-pass-startup.js?v=moment-photo-replies-20270101',
  './player-pass-integration.js?v=unfashionably-late-20261230',
  './player-pass-ui.js?v=trophy-stability-20261229',
  './arcade-news-operator.js?v=news-touch-fix-20261228',
  './arcade-news.js?v=moments-20261230',
  './arcade-news.css?v=news-touch-fix-20261228',
  './advanced-player-stats.js?v=20261222',
  './trophy-points.js?v=moments-20261230',
  './trophy-hunter-trends.js?v=trivia-career-20261228',
  './fight-club-awards.js?v=trophy-progress-20261228',
  './performance-badges.js?v=20261222',
  './trophy-hunter-compare.js?v=season-achievements-20261226',
  './trophy-hunter-compare.css?v=season-achievements-20261226',
  './script.js?v=unfashionably-late-20261230',
  './notification-navigation.js?v=moments-photo-20261230',
  './arcade-live.js?v=performance-20261222',
  './guy-night-rankings.css?v=guy-night-reward-flags-20261223',
  './guy-night-rankings.js?v=guy-night-reward-flags-20261223',
  './guy-night-rankings.json',
  './game-marquee.js',
  './game-logo-map.json',
  './iscored-game-scoring.json',
  './iscored-game-tags.json',
  './achievement-showcase.js?v=moments-20261230',
  './daily-retro-trivia.css?v=trivia-weekly-20261226',
  './daily-retro-trivia.js?v=attract-legends-20261230',
  './trivia-permanent-awards.js?v=sole-platinum-20261229',
  './trivia-attract.js?v=trivia-rewind-20261230',
  './birthday-spotlight.js?v=badge-week-20261222',
  './birthday-spotlight.css?v=birthday-week-20261222',
  './attract-extras.js?v=retro-interludes-20261230',
  './attract-fun-facts.json',
  './assets/scumbag-alley.webp',
  './assets/scumbag-title.webp',
  './assets/hero-plaza.webp',
  './assets/hero-title.webp',
  './attract-legends.js?v=attract-legends-20261230',
  './attract-retro.js?v=retro-interludes-20261230',
  './attract-mode.js?v=retro-interludes-20261230',
  './attract-visuals.css?v=retro-interludes-20261230',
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

  // Live-only requests must never create cache entries or serve stale data.
  // Repeated timestamped feed requests otherwise accumulate indefinitely.
  if (request.cache === 'no-store') return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        // A full/unavailable cache must not discard a successful network response.
        try { const cache=await caches.open(CACHE); await cache.put(request,response.clone()); } catch (_) {}
      }
      return response;
    } catch (error) {
      try {
        const cached=await caches.match(request);
        if(cached)return cached;
        if(request.mode==='navigate'){
          const cache=await caches.open(CACHE),fallback=await cache.match('./index.html');
          if(fallback)return fallback;
        }
      } catch (_) {}
      throw error;
    }
  })());
});
