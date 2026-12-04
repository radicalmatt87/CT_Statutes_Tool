const CACHE_NAME = "ct-statutes-ghp-cache-v2";
const SHELL_URLS = ["./", "./index.html", "./manifest.json"];

self.addEventListener("install", (event) => {
  // Precache lightweight shell immediately so Service Worker activates in <50ms on iOS!
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const existingFull = await cache.match(new URL("./full-app.html", self.registration.scope).href);
      for (const rel of SHELL_URLS) {
        try {
          if (existingFull && (rel === "./" || rel === "./index.html")) continue;
          const resp = await fetch(new URL(rel, self.registration.scope).href, { cache: "no-cache" });
          if (resp && resp.ok) await cache.put(new URL(rel, self.registration.scope).href, resp);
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
  if (url.origin !== self.location.origin) return;

  const scopeRoot = new URL("./", self.registration.scope).href;
  const scopeIndex = new URL("./index.html", self.registration.scope).href;
  const fullAppKey = new URL("./full-app.html", self.registration.scope).href;

  if (req.mode === "navigate" || url.href.split("?")[0] === scopeRoot || url.href.split("?")[0] === scopeIndex) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const fullApp = await cache.match(fullAppKey, { ignoreSearch: true });
      if (fullApp) return fullApp;
      const shell = (await cache.match(scopeIndex, { ignoreSearch: true })) || (await cache.match(scopeRoot, { ignoreSearch: true }));
      try {
        return await fetch(req);
      } catch (err) {
        if (shell) return shell;
        throw err;
      }
    })());
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const net = await fetch(req);
      if (net && net.ok && url.pathname.endsWith("manifest.json")) {
        cache.put(req, net.clone());
      }
      return net;
    })
  );
});
