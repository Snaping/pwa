/**
 * sw.js — Service Worker for offline-first PWA
 * Strategy: Stale-While-Revalidate for app shell, Cache-First for CDN
 */

const CACHE_NAME = 'notes-pwa-v1';

const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/css/style.css',
  '/js/app.js',
  '/js/db.js',
  '/js/markdown.js',
  '/js/sync.js',
  '/js/search.js',
  '/manifest.json',
  '/icons/icon-192.svg',
  '/icons/icon-512.svg',
];

const CDN_ASSETS = [
  'https://unpkg.com/dexie@3/dist/dexie.js',
  'https://unpkg.com/marked@9/marked.min.js',
];

// ─── Install: Pre-cache all assets ──────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Pre-caching assets…');
      // Use allSettled so one failure doesn't block install
      return Promise.allSettled(
        [...STATIC_ASSETS, ...CDN_ASSETS].map((url) =>
          cache.add(url).catch((err) => {
            console.warn('[SW] Cache miss:', url, err.message);
          })
        )
      );
    })
  );
  self.skipWaiting();
});

// ─── Activate: Purge old caches ─────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// ─── Fetch: Stale-While-Revalidate ──────────────────
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only handle GET requests
  if (request.method !== 'GET') return;

  // Skip non-http(s) schemes
  if (!request.url.startsWith('http')) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      // Stale-while-revalidate: return cache immediately, update in background
      const fetchPromise = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached); // fallback to cache on network error

      // If cached, return cache + background refresh; otherwise wait for network
      return cached || fetchPromise.catch(() => {
        // Final offline fallback for navigation
        if (request.mode === 'navigate') {
          return caches.match('/index.html');
        }
        return new Response('Offline — Notes PWA', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain' },
        });
      });
    })
  );
});

// ─── Background Sync (placeholder for future use) ──
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-notes') {
    event.waitUntil(
      // Future: push pending changes to server
      console.log('[SW] Background sync: sync-notes')
    );
  }
});

// ─── Push Notifications (placeholder) ──────────────
self.addEventListener('push', (event) => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(
    self.registration.showNotification(data.title || 'Note Update', {
      body: data.body || '',
      icon: '/icons/icon-192.svg',
      badge: '/icons/icon-192.svg',
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow('/'));
});
