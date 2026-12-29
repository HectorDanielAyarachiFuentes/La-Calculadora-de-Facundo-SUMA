// Service Worker para uso sin conexión de La Calculadora de Facundo +
const CACHE_NAME = 'facundo-calc-v4';
const ASSETS = [
  './',
  './index.html',
  './calculadorafavicon.svg',
  './manifest.json',
  './scss/main.min.css',
  './js/main.js',
  './js/ui.js',
  './js/utils.js',
  './js/theme.js',
  './js/history.js',
  './js/voiceAssistant.js',
  './js/calculation.js',
  './js/exportCard.js',
  './js/confetti.js',
  './js/icons.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
