const CACHE_NAME = "agromate-shell-v1";
const APP_SHELL = [
  "/",
  "/manifest.json",
  "/icons/agromate-192.png",
  "/icons/agromate-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      const page = await fetch("/");
      if (!page.ok) throw new Error(`App shell request failed (${page.status}).`);
      const html = await page.clone().text();
      await cache.put("/", page);
      const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)]
        .map((match) => new URL(match[1], self.location.origin).pathname);
      await cache.addAll([...APP_SHELL.slice(1), ...assets]);
    } catch (error) {
      console.error("AgroMate app shell could not be cached for offline use.", error);
      throw error;
    }
  })());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => name.startsWith("agromate-shell-") && name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            try {
              await (await caches.open(CACHE_NAME)).put("/", response.clone());
            } catch (error) {
              console.warn("Could not refresh the offline app shell.", error);
            }
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || caches.match("/"))
    );
    return;
  }

  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(request).then((cached) =>
        cached ||
        fetch(request).then(async (response) => {
          if (response.ok) {
            try {
              await (await caches.open(CACHE_NAME)).put(request, response.clone());
            } catch (error) {
              console.warn("Could not cache an offline app asset.", error);
            }
          }
          return response;
        })
      )
    );
  }
});
