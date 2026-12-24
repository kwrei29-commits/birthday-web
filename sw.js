/* Service worker untuk birthday-web: bikin halaman + foto + lagu tetap bisa
   dibuka walau sinyal jelek / offline setelah kunjungan pertama.

   Aturan:
   - Navigasi (HTML): network-first, fallback ke cache kalau offline.
     Jadi perubahan terbaru selalu kebaca selama ada internet.
   - Aset same-origin (foto, audio, ikon) & Google Fonts: cache-first +
     update di belakang layar.
   Naikkan CACHE_VERSION tiap kali daftar CORE atau strategi berubah. */
const CACHE_VERSION = 'v1';
const CACHE = `birthday-web-${CACHE_VERSION}`;
const CORE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/foto/WhatsApp-Foto-06.jpg',
  '/foto/WhatsApp-Foto-13.jpg',
  '/foto/WhatsApp-Foto-36.jpg',
  '/romantic.mp3',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // allSettled: satu aset gagal tidak membatalkan seluruh instalasi.
    await Promise.allSettled(CORE.map((url) => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // HTML: network-first supaya selalu dapat versi terbaru saat online.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          const copy = res.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put('/index.html', copy)).catch(() => {}));
        }
        return res;
      } catch (err) {
        const cache = await caches.open(CACHE);
        const cached = (await cache.match('/index.html')) || (await cache.match('/'));
        return cached || Response.error();
      }
    })());
    return;
  }

  const sameOrigin = url.origin === self.location.origin;
  const isWebFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!sameOrigin && !isWebFont) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req);
    const network = fetch(req).then((res) => {
      // Hanya simpan respons penuh yang sukses (bukan 206 partial / opaque).
      if (res && res.status === 200) {
        const copy = res.clone();
        event.waitUntil(cache.put(req, copy).catch(() => {}));
      }
      return res;
    });
    if (cached) {
      event.waitUntil(network.catch(() => {}));
      return cached;
    }
    try {
      return await network;
    } catch (err) {
      return Response.error();
    }
  })());
});
