const CACHE_NAME = "ct-statutes-ghp-cache-v1";
const REPO_API = "https://api.github.com/repos/radicalmatt87/CT_Statutes_Tool/contents";
const FALLBACK_APK = "./CT_Statutes_Tool_v17.apk";

function pickNewestApk(items) {
  if (!Array.isArray(items)) return null;
  const apks = items.filter((x) => x && typeof x.name === "string" && x.name.toLowerCase().endsWith(".apk"));
  if (!apks.length) return null;
  apks.sort((a, b) => {
    const va = parseInt((a.name.match(/v(\d+)/i) || [0, 0])[1], 10) || 0;
    const vb = parseInt((b.name.match(/v(\d+)/i) || [0, 0])[1], 10) || 0;
    return vb - va;
  });
  return { url: "./" + apks[0].name, sha: apks[0].sha || apks[0].name };
}

function extractHtmlFromApkBuffer(buf) {
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  const dec = new TextDecoder("utf-8");
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("ZIP EOCD not found");
  const cdCount = view.getUint16(eocd + 10, true);
  let ptr = view.getUint32(eocd + 16, true);
  for (let n = 0; n < cdCount; n++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const compMethod = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOff = view.getUint32(ptr + 42, true);
    const name = dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    if (name === "assets/index.html" && compMethod === 0) {
      const start = localOff + 30 + view.getUint16(localOff + 26, true) + view.getUint16(localOff + 28, true);
      let html = dec.decode(bytes.subarray(start, start + compSize));
      html = html.replace('[data-action="trigger-import-json"] { display: none !important; }', "");
      return html;
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error("assets/index.html not found in APK");
}

async function syncAppFromRepoApk() {
  const cache = await caches.open(CACHE_NAME);
  let target = { url: FALLBACK_APK, sha: "fallback-v17" };
  try {
    const apiResp = await fetch(REPO_API, { cache: "no-store" });
    if (apiResp.ok) {
      const found = pickNewestApk(await apiResp.json());
      if (found) target = found;
    }
  } catch (e) {}

  const shaResp = await cache.match("./__apk_sha__");
  const cachedSha = shaResp ? await shaResp.text() : "";
  const existingApp = await cache.match("./index.html");
  if (existingApp && cachedSha === target.sha) {
    return await existingApp.text();
  }

  const apkResp = await fetch(target.url, { cache: "no-cache" });
  if (!apkResp.ok) throw new Error("APK HTTP " + apkResp.status);
  const html = extractHtmlFromApkBuffer(await apkResp.arrayBuffer());
  const headers = { "Content-Type": "text/html; charset=utf-8" };
  await cache.put("./", new Response(html, { status: 200, headers }));
  await cache.put("./index.html", new Response(html, { status: 200, headers }));
  await cache.put("./__apk_sha__", new Response(target.sha, { status: 200 }));
  try { await cache.put("./manifest.json", await fetch("./manifest.json")); } catch (e) {}
  return html;
}

self.addEventListener("install", (event) => {
  event.waitUntil(syncAppFromRepoApk().then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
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

  if (req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith("/index.html")) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = (await cache.match("./index.html")) || (await cache.match("./"));
      if (cached) {
        // Silently check in background if a newer APK revision was uploaded to the repo
        event.waitUntil(syncAppFromRepoApk().catch(() => {}));
        return cached;
      }
      try {
        const html = await syncAppFromRepoApk();
        return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
      } catch (e) {
        return fetch(req);
      }
    })());
    return;
  }

  event.respondWith(caches.match(req).then((c) => c || fetch(req)));
});
