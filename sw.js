// Offline cache for all tools. Bump VERSION on every release so phones pick up the new pages.
const VERSION = 'v17';
const FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-180.png',
  './haemo/', './haemo/index.html', './ecg/', './ecg/index.html'];
// cache: 'reload' / 'no-cache' skip the browser's HTTP cache: GitHub Pages lets it keep pages for 10 min,
// which made a new release show up only on a later open.
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Network first (always newest when online), cache when offline. ?menu and #tab are ignored when matching.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const same = new URL(e.request.url).origin === self.location.origin;
  const req = same ? new Request(e.request.url, {cache: 'no-cache', credentials: 'same-origin'}) : e.request;
  e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true})));
});
