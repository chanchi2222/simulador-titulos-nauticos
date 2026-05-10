/**
 * sw.js — Service Worker del Simulador PER Nacional Pro
 *
 * Estrategia:
 *  - Cache-first para assets estáticos (JS, CSS, fuentes)
 *  - Network-first para llamadas a Supabase (datos dinámicos)
 *  - Fallback offline básico si no hay red
 */

const CACHE_NAME    = 'per-pro-v1';
const OFFLINE_URL   = '/offline.html';

// Assets a pre-cachear en la instalación
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
];

// ─── INSTALL ────────────────────────────────────────────
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_ASSETS))
  );
});

// ─── ACTIVATE ───────────────────────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// ─── FETCH ──────────────────────────────────────────────
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // No interceptar solicitudes de Supabase ni extensiones de Chrome
  if (
    url.hostname.includes('supabase') ||
    url.protocol === 'chrome-extension:' ||
    event.request.method !== 'GET'
  ) {
    return;
  }

  // Para navegación de páginas: network-first con fallback a caché
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match('/index.html') || caches.match('/')
      )
    );
    return;
  }

  // Para assets (JS/CSS/fonts/images): cache-first
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;

      return fetch(event.request).then(response => {
        // Solo cacheamos respuestas válidas
        if (!response || response.status !== 200 || response.type === 'opaque') {
          return response;
        }

        const toCache = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, toCache));
        return response;
      }).catch(() => {
        // Fallback de imagen si falla
        if (event.request.destination === 'image') {
          return new Response('', { status: 204 });
        }
        return new Response('Sin conexión', { status: 503 });
      });
    })
  );
});
