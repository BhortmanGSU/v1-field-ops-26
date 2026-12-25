const CACHE_NAME = "v1-field-ops-cache-v7";
const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./payload.enc.json",
  "./simulator.js",
  "./workbench.js",
  "./app.js",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./assets/venue-exterior.jpg",
  "./assets/stadium-interior.jpg",
  "./assets/truck-shading-bay.jpg",
  "./assets/peacock-cad.png",
  "./assets/b2-cad.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-first so updates land immediately while online; falls back to cache offline in the TV truck
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((resp) => {
        if (resp && resp.status === 200) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
        }
        return resp;
      })
      .catch(() => caches.match(event.request).then((c) => c || caches.match("./index.html")))
  );
});
