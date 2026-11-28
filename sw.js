// Masraf Paylaş-2 – çevrimdışı önbellek.
// Uygulamayı güncellediğinizde sürüm numarasını artırın (v1 → v2 ...).
const CACHE = 'masraf-paylas-2-v1';
const FILES = [
  './',
  './index.html',
  './app.js',
  './firebase-config.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './lib/firebase-app-compat.js',
  './lib/firebase-auth-compat.js',
  './lib/firebase-firestore-compat.js',
  './lib/jspdf.umd.min.js',
  './lib/pdf-fonts.js',
  './fonts/bricolage-grotesque-latin-600-normal.woff2',
  './fonts/bricolage-grotesque-latin-700-normal.woff2',
  './fonts/bricolage-grotesque-latin-ext-600-normal.woff2',
  './fonts/bricolage-grotesque-latin-ext-700-normal.woff2',
  './fonts/figtree-latin-400-normal.woff2',
  './fonts/figtree-latin-500-normal.woff2',
  './fonts/figtree-latin-600-normal.woff2',
  './fonts/figtree-latin-700-normal.woff2',
  './fonts/figtree-latin-ext-400-normal.woff2',
  './fonts/figtree-latin-ext-500-normal.woff2',
  './fonts/figtree-latin-ext-600-normal.woff2',
  './fonts/figtree-latin-ext-700-normal.woff2',
  './fonts/ibm-plex-mono-latin-500-normal.woff2',
  './fonts/ibm-plex-mono-latin-600-normal.woff2',
  './fonts/ibm-plex-mono-latin-ext-500-normal.woff2',
  './fonts/ibm-plex-mono-latin-ext-600-normal.woff2',
];
// Bu dosyalar her açılışta önce internetten denenir (güncel kalsınlar), yoksa önbellekten gelir.
const FRESH = ['index.html', 'app.js', 'firebase-config.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Firebase sunucularına giden istekler (farklı alan adı) önbelleğe alınmaz
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const isPage = req.mode === 'navigate';
  const fresh = isPage || FRESH.some((f) => url.pathname.endsWith('/' + f));
  if (fresh) {
    const key = isPage ? './index.html' : req;
    event.respondWith(
      fetch(req)
        .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); } return res; })
        .catch(() => caches.match(key, { ignoreSearch: true }))
    );
    return;
  }
  event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
