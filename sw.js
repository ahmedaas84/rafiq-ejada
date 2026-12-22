/* ==========================================================================
   رفيق إجادة — Service Worker للعمل الكامل دون إنترنت مع تحديث فوري في المتصفح
   ========================================================================== */

const CACHE_NAME = "ejada-desk-pwa-v7";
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

function isAppShellRequest(req, url) {
  if (req.mode === "navigate") return true;
  const p = url.pathname;
  if (p.includes("/libs/")) return false;
  return (
    p.endsWith("/") ||
    p.endsWith(".html") ||
    p.endsWith(".css") ||
    p.endsWith(".js") ||
    p.endsWith("manifest.json")
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          CORE_ASSETS.map((asset) =>
            fetch(new Request(asset, { cache: "reload" }))
              .then((res) => {
                if (res && res.ok) return cache.put(asset, res);
              })
              .catch(() => {})
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Only handle same-origin requests; never cache local desktop API or mobile bridge calls
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/mobile")) {
    return;
  }

  // Network-First for app shell (HTML/CSS/JS/manifest) so browser & PWA always get fresh updates online
  if (isAppShellRequest(req, url)) {
    event.respondWith(
      fetch(req.url, { cache: "no-cache" })
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;
            if (req.mode === "navigate") return caches.match("./index.html", { ignoreSearch: true });
            return cached;
          })
        )
    );
    return;
  }

  // Cache-First for static assets (fonts, bundled libs, icons)
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match("./index.html", { ignoreSearch: true }));
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetView = (event.notification.data && event.notification.data.view) || "progress";
  const targetUrl = new URL(`./index.html#${targetView}`, self.location.origin + self.location.pathname).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.postMessage({ type: "OPEN_VIEW", view: targetView });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
