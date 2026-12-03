// Service worker : rend l'application installable et utilisable hors connexion.
//
//  - Fichiers de l'application : "réseau d'abord" (toujours à jour quand on est en ligne),
//    copie de secours en cache pour le hors-ligne.
//  - Photos : "cache d'abord" (affichage instantané, hors ligne).
//  - Open Food Facts : réseau d'abord, cache en secours.
//  - Google Apps Script (synchronisation) : jamais mis en cache.
//
// Après une modification des fichiers, augmentez VERSION pour forcer la mise à jour.

const VERSION = 'v1.0.0';
const APP_CACHE = 'cuisine-app-' + VERSION;
const IMG_CACHE = 'cuisine-img-v1';
const DATA_CACHE = 'cuisine-data-v1';
const MAX_IMAGES = 400;

const APP_FILES = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/db.js', './js/sync.js', './js/schema.js', './js/utils.js', './js/ui.js',
  './js/units.js', './js/parser.js', './js/nutrition.js', './js/off.js', './js/shopping.js',
  './js/insights.js', './js/scanner.js', './js/data/aliments.js',
  './js/views/home.js', './js/views/recipes.js', './js/views/planner.js', './js/views/courses.js',
  './js/views/stock.js', './js/views/product.js', './js/views/suggestions.js', './js/views/history.js',
  './js/views/settings.js', './js/views/welcome.js', './js/views/ingredient-ref.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(APP_CACHE).then(c => c.addAll(APP_FILES)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('cuisine-app-') && k !== APP_CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

async function networkFirst(request, cacheName, timeoutMs = 4000) {
  const cache = await caches.open(cacheName);
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), timeoutMs))
    ]);
    if (response && (response.ok || response.type === 'opaque')) cache.put(request, response.clone());
    return response;
  } catch (e) {
    const cached = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (cached) return cached;
    if (request.mode === 'navigate') return (await cache.match('./index.html')) || Response.error();
    throw e;
  }
}

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && (response.ok || response.type === 'opaque')) {
    cache.put(request, response.clone());
    trimCache(cacheName, MAX_IMAGES);
  }
  return response;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Synchronisation Google : toujours en direct
  if (/script\.google(usercontent)?\.com$/.test(url.hostname)) return;

  // Fichiers de l'application
  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(req, APP_CACHE));
    return;
  }

  // Photos (Google Drive, sites de recettes, Open Food Facts…)
  if (req.destination === 'image') {
    event.respondWith(cacheFirst(req, IMG_CACHE).catch(() => Response.error()));
    return;
  }

  // Open Food Facts (produits déjà consultés disponibles hors ligne)
  if (url.hostname.endsWith('openfoodfacts.org')) {
    event.respondWith(networkFirst(req, DATA_CACHE, 8000));
    return;
  }

  // Bibliothèque de scan (CDN)
  if (url.hostname === 'unpkg.com') {
    event.respondWith(cacheFirst(req, DATA_CACHE));
  }
});
