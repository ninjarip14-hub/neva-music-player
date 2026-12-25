/* Keeps the app itself on the device, so songs play without a connection. */
const CACHE = "neva-app-v2";
const ASSET = /^\/(_next\/static|icons)\/|\.webmanifest$/;

async function precache() {
  const cache = await caches.open(CACHE);
  const page = await fetch("/", { cache: "no-store" });
  await cache.put("/", page.clone());
  const urls = new Set((await page.text()).match(/\/_next\/static\/[^"'\\\s)]+/g) ?? []);
  for (const url of [...urls].filter((u) => u.includes(".css"))) {
    const css = await (await fetch(url)).text();
    for (const [, path] of css.matchAll(/url\(["']?([^"')]+\.woff2)/g)) {
      urls.add(new URL(path, new URL(url, location.origin)).pathname);
    }
  }
  await Promise.all([...urls].map((url) => cache.add(url).catch(() => {})));
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(precache().catch(() => {}));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;

  if (request.mode === "navigate" && url.pathname === "/") {
    // Always the newest page when online, the saved one when not.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE).then((cache) => cache.put("/", copy)));
          }
          return response;
        })
        .catch(async () => (await caches.match("/")) ?? Response.error()),
    );
  } else if (ASSET.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
            }
            return response;
          }),
      ),
    );
  }
});
