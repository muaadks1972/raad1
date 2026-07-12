// Grade Report service worker.
// - Bumped cache version to force old clients to invalidate stale bundles.
// - Network-first for HTML + JS/CSS so app updates propagate immediately.
// - Cache-first only for static images/fonts/icons.
const CACHE = "grade-report-v4";
const CORE = ["/manifest.json", "/icon.svg", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE).catch(() => null)));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});

// Focus/open the chat page when a notification is clicked
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientsArr) => {
      for (const c of clientsArr) {
        if ("focus" in c) {
          c.postMessage({ type: "OPEN_CHAT" });
          return c.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow("/chat");
    })
  );
});

function isStaticAsset(url) {
  return /\.(png|jpg|jpeg|gif|svg|ico|webp|woff2?|ttf|otf)$/i.test(url.pathname);
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.pathname.startsWith("/api")) return;
  if (url.origin !== location.origin) return;

  // Network-first for navigations and JS/CSS bundles (so updates land immediately)
  if (e.request.mode === "navigate" || /\.(js|css|json|map)$/i.test(url.pathname) || url.pathname === "/") {
    e.respondWith(
      fetch(e.request).then((resp) => {
        // Cache a copy for offline fallback only
        const copy = resp.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => null);
        return resp;
      }).catch(() => caches.match(e.request).then((r) => r || caches.match("/")))
    );
    return;
  }

  // Cache-first for static assets (images/fonts)
  if (isStaticAsset(url)) {
    e.respondWith(
      caches.match(e.request).then((r) =>
        r || fetch(e.request).then((resp) => {
          const copy = resp.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => null);
          return resp;
        })
      )
    );
  }
});
