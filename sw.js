/* Open Square Pulse service worker: keeps the app working offline.
   Network first, so a new upload appears on the next online visit.
   Records live in localStorage and are never touched here. */
'use strict';

// Cache storage is shared by every project on the same domain, so only
// caches with this prefix may be deleted.
const PREFIX = 'open-square-pulse-';
const CACHE = `${PREFIX}v1`;
const FILES = ['./', 'index.html', 'style.css', 'script.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const URLS = new Set(FILES.map(file => new URL(file, self.location).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE)
    .then(cache => cache.addAll(FILES.map(file => new Request(file, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = request.url.split(/[?#]/)[0];
  if (request.method !== 'GET' || !URLS.has(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(url, response.clone());
      return response;
    } catch (error) {
      const saved = await cache.match(url);
      if (saved) return saved;
      throw error;
    }
  })());
});
