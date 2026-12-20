const CACHE_NAME = "udyamsathi-shell-v2";
const SHELL_ASSETS = ["/", "/index.html", "/manifest.json", "/icons/icon-192.svg", "/icons/icon-512.svg"];

const isLocalhost = (hostname) =>
  hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";

self.addEventListener("install", (event) => {
  if (isLocalhost(self.location.hostname)) {
    self.skipWaiting();
    return;
  }
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => isLocalhost(self.location.hostname) || k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => {
        if (isLocalhost(self.location.hostname)) {
          return self.registration.unregister().catch(() => {});
        }
        return undefined;
      })
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Never intercept or cache API calls, non-GET requests, or cross-origin requests.
  if (
    url.pathname === "/api" ||
    url.pathname.startsWith("/api/") ||
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    isLocalhost(self.location.hostname)
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === "basic") {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match("/")))
  );
});
