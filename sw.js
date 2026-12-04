// Service worker: lets the dashboard open offline.
// Bump VERSION whenever you change a cached file so installed copies update.
const VERSION = "jdsd-v23";
const SHELL = [
  "dashboard.html",
  "invoice.html",
  "portal.html",
  "quiz.html",
  "index.html",
  "terms.html",
  "css/style.css",
  "css/home.css",
  "images/work-javanie.jpg",
  "images/ridges.svg",
  "css/dashboard.css",
  "css/invoice.css",
  "css/pay.css",
  "css/portal.css",
  "css/quiz.css",
  "css/terms.css",
  "js/store.js",
  "js/dom.js",
  "js/https.js",
  "js/pwa.js",
  "js/account.js",
  "js/services.js",
  "js/dashboard.js",
  "js/invoice.js",
  "js/portal.js",
  "js/quiz.js",
  "js/main.js",
  "images/forest.webp",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "manifest.webmanifest",
];
const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Serve the cached copy at once, refresh it in the background
function staleWhileRevalidate(request) {
  return caches.open(VERSION).then((cache) =>
    cache.match(request, { ignoreSearch: true }).then((cached) => {
      const fresh = fetch(request)
        .then((res) => {
          if (res && res.ok) cache.put(request, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || fresh;
    }),
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  // Everything else (PayPal, other APIs) goes straight to the network
  if (!sameOrigin && !FONT_HOSTS.includes(url.hostname)) return;

  if (req.mode === "navigate") {
    // Pages: try the network first so changes show up, fall back to the cache offline
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true }).then((m) => m || caches.match("dashboard.html")),
        ),
    );
    return;
  }
  event.respondWith(staleWhileRevalidate(req));
});
