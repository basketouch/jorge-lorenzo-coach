// La página y los datos de sesión deben solicitarse siempre a la red.
// Solo los iconos públicos pertenecen a la caché de English Coach.
const CACHE = "english-coach-v2";
const ICONS = ["/icons/english-192.png", "/icons/english-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.delete("english-coach-v1").then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      !ICONS.includes(url.pathname) || url.search) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && !response.redirected && response.headers.get("content-type")?.startsWith("image/")) {
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
