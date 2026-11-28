// Masraf Paylaş-2 – çevrimdışı önbellek.
// Uygulamayı güncellediğinizde sürüm numarasını artırın (v2 → v3 ...).
const CACHE = 'masraf-paylas-2-v2';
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
  './fonts2/plus-jakarta-sans-latin-400-normal.woff2',
  './fonts2/plus-jakarta-sans-latin-500-normal.woff2',
  './fonts2/plus-jakarta-sans-latin-600-normal.woff2',
  './fonts2/plus-jakarta-sans-latin-700-normal.woff2',
  './fonts2/plus-jakarta-sans-latin-ext-400-normal.woff2',
  './fonts2/plus-jakarta-sans-latin-ext-500-normal.woff2',
  './fonts2/plus-jakarta-sans-latin-ext-600-normal.woff2',
  './fonts2/plus-jakarta-sans-latin-ext-700-normal.woff2',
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
  // Firebase, Google girişi ve kur servisi (farklı alan adı) önbelleğe alınmaz
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Firebase'in giriş penceresi yolları
  if (url.pathname.includes('/__/')) return;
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
