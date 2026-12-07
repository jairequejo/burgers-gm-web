const CACHE_NAME = "burgers-gm-v3";
const stations = ["gerencia", "mesas", "cocina", "reparto"];

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./equipo/",
  "./equipo/index.html",
  "./mesa/",
  "./mesa/index.html",
  "./manifest.webmanifest",
  "./assets/js/portal-pwa.js",
  ...["equipo", ...stations].map(station => "./equipo/apps/" + station + ".webmanifest"),
  "./assets/css/menu.css",
  "./assets/css/panel.css",
  "./assets/css/mesa.css",
  "./assets/fonts/barlow-condensed-700.woff2",
  "./assets/fonts/barlow-condensed-800.woff2",
  "./assets/fonts/manrope-400-800.woff2",
  "./assets/js/accessibility.js",
  "./assets/js/menu.js",
  "./assets/js/mesa.js",
  "./assets/js/menu-install.js",
  "./assets/js/local-gallery.js",
  "./assets/js/drink-images.js",
  "./assets/js/meal-images.js",
  "./assets/js/side-images.js",
  "./assets/js/category-icons.js",
  "./assets/js/qr-generator.js",
  "./assets/js/notifications.js",
  "./assets/js/panel.js",
  "./assets/js/database.js",
  "./assets/js/catalog.js",
  "./assets/js/products.js",
  "./assets/js/sales-export.js",
  "./assets/js/supabase-config.js",
  "./assets/js/offline-queue.js",
  "./assets/vendor/qrcodegen.js",
  "./assets/vendor/supabase-2.95.3.min.js",
  "./assets/vendor/write-excel-file-2.3.10.min.js",
  "./assets/images/web/logo.webp"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(PRECACHE_URLS.map((url) =>
        fetch(url, { cache: "no-store" })
          .then((response) => (response.ok ? cache.put(url, response) : null))
          .catch(() => null)
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.hostname === "supabase.co" || url.hostname.endsWith(".supabase.co")) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const fallbackUrl = url.pathname.includes("/equipo")
            ? "./equipo/index.html"
            : url.pathname.includes("/mesa")
              ? "./mesa/index.html"
              : "./index.html";
          return (await caches.match(fallbackUrl)) || Response.error();
        })
    );
    return;
  }

  const isOwnAsset = url.origin === self.location.origin;
  const isCdnAsset = url.hostname === "cdn.jsdelivr.net";
  if (!isOwnAsset && !isCdnAsset) return;

  // HTML, CSS, JS y manifiesto propios siempre en Network-First para cargar el último commit al instante.
  if (isOwnAsset && /\.(css|js|webmanifest|html)$/i.test(url.pathname)) {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || Response.error())
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && (response.ok || response.type === "opaque")) {
            const copy = response.clone();
            return caches.open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch(() => {})
              .then(() => response);
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }
      return networkFetch.then((response) => response || Response.error());
    })
  );
});
