/* ==========================================================================
   رفيق إجادة — Service Worker للعمل الكامل دون إنترنت (Offline-First PWA)
   ========================================================================== */

const CACHE_NAME = "ejada-desk-pwa-v4";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./apple-touch-icon.png",
  "./css/fonts.css",
  "./css/ejada.css",
  "./js/data_defaults.js",
  "./js/storage.js",
  "./js/exports.js",
  "./js/app.js",
  "./libs/xlsx.full.min.js",
  "./libs/jszip.min.js",
  "./libs/html2pdf.bundle.min.js",
  "./libs/qrcode.min.js",
  "./assets/default-logo.png",
  "./assets/ejada-icon.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never cache local desktop API or mobile bridge calls
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/mobile")) {
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      }).catch(() => caches.match("./index.html"));
    })
  );
});
