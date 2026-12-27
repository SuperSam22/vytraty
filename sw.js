// VERSION і FILES оновлює tools/update-sw.mjs. Запускай його після кожної зміни файлів.
const VERSION = '93fb906e116f';
const FILES = [
  'assets/fonts/golos-cyrillic-ext.woff2',
  'assets/fonts/golos-cyrillic.woff2',
  'assets/fonts/golos-latin.woff2',
  'assets/icon-180.png',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable-512.png',
  'css/app.css',
  'css/tokens.css',
  './',
  'js/app.js',
  'js/backup.js',
  'js/boot.js',
  'js/categories.js',
  'js/changes.js',
  'js/csv.js',
  'js/dates.js',
  'js/db.js',
  'js/dom.js',
  'js/files.js',
  'js/helper.js',
  'js/icons.js',
  'js/import.js',
  'js/money.js',
  'js/photos.js',
  'js/rate.js',
  'js/summary.js',
  'js/theme.js',
  'js/ui/add.js',
  'js/ui/categories.js',
  'js/ui/helper.js',
  'js/ui/home.js',
  'js/ui/import.js',
  'js/ui/income.js',
  'js/ui/parts.js',
  'js/ui/photos.js',
  'js/ui/records.js',
  'js/ui/ring.js',
  'js/ui/settings.js',
  'js/update.js',
  'manifest.webmanifest',
];
const PREFIX = 'vytraty-expense-tracker-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  // cache: 'reload' обходить кеш браузера, щоб не зберегти стару версію файлу
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request.mode === 'navigate' && !request.url.includes('/tests/') ? './' : request, { ignoreSearch: true });
    return hit ?? fetch(request);
  })());
});
