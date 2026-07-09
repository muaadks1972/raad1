// Minimal service worker: cache-first for same-origin static assets.
const CACHE = "grade-report-v1";
const CORE = ["/", "/manifest.json", "/icon.svg"];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE).catch(() => null)));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // Never cache API or non-GET
  if (e.request.method !== "GET" || url.pathname.startsWith("/api")) return;
  // Network-first for HTML documents (SPA index)
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request).catch(() => caches.match("/"))
    );
    return;
  }
  // Cache-first for other same-origin assets
  if (url.origin === location.origin) {
    e.respondWith(
      caches.match(e.request).then((r) =>
        r || fetch(e.request).then((resp) => {
          const copy = resp.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => null);
          return resp;
        }).catch(() => r)
      )
    );
  }
});
