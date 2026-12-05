const CACHE_NAME = "ct-statutes-webapp-rev26";
const APP_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./apple-touch-icon.png",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const rel of APP_ASSETS) {
        try {
          const url = new URL(rel, self.registration.scope).href;
          const resp = await fetch(url, { cache: "reload" });
          if (resp && resp.ok) {
            await cache.put(url, resp);
          }
        } catch (e) {}
      }
    }).then(() => self.skipWaiting())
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
  // Allow live 3-source statutory checks (cga.ct.gov, jud.ct.gov, huggingface.co) straight to network
  if (url.origin !== self.location.origin) return;

  const scopeRoot = new URL("./", self.registration.scope).href;
  const scopeIndex = new URL("./index.html", self.registration.scope).href;

  if (req.mode === "navigate" || url.href.split("?")[0] === scopeRoot || url.href.split("?")[0] === scopeIndex) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = (await cache.match(scopeIndex, { ignoreSearch: true })) || (await cache.match(scopeRoot, { ignoreSearch: true }));
      if (cached) {
        // Refresh cache silently in background when online while serving instantly offline-first
        event.waitUntil(
          fetch(scopeIndex, { cache: "no-cache" }).then(async (net) => {
            if (net && net.ok) {
              await cache.put(scopeIndex, net.clone());
              await cache.put(scopeRoot, net);
            }
          }).catch(() => {})
        );
        return cached;
      }
      const net = await fetch(req);
      if (net && net.ok) {
        await cache.put(scopeIndex, net.clone());
        await cache.put(scopeRoot, net.clone());
      }
      return net;
    })());
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const net = await fetch(req);
      if (net && net.ok) {
        cache.put(req, net.clone());
      }
      return net;
    })
  );
});
