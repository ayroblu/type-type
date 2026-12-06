/// <reference lib="webworker" />
export {};
declare const self: ServiceWorkerGlobalScope & { __PRECACHE_MANIFEST: PrecacheEntry[] };

const precacheAtomically = true;

const cacheName = `precache-${self.registration.scope}`;
const precacheUrls = self.__PRECACHE_MANIFEST.map(toPrecacheUrl);
const routes = buildRoutes(precacheUrls);

self.addEventListener("install", (event) => event.waitUntil(precache()));
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("activate", (event) => event.waitUntil(removeStaleEntries()));

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = routes.get(toRoute(event.request.url));
  if (url) event.respondWith(cacheFirst(event.request, url));
});

interface PrecacheEntry {
  url: string;
  revision: string;
}

function toPrecacheUrl({ url, revision }: PrecacheEntry): string {
  const precacheUrl = new URL(url, self.registration.scope);
  precacheUrl.searchParams.set("revision", revision);
  return precacheUrl.href;
}

function buildRoutes(urls: string[]): Map<string, string> {
  const routes = new Map<string, string>();
  for (const url of urls) {
    const route = toRoute(url);
    routes.set(route, url);
    if (route.endsWith("/index.html")) routes.set(route.slice(0, -"index.html".length), url);
  }
  return routes;
}

function toRoute(href: string): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}`;
}

async function precache() {
  const cache = await caches.open(cacheName);
  const cached = new Set((await cache.keys()).map((request) => request.url));
  const missing = precacheUrls.filter((url) => !cached.has(url));
  if (precacheAtomically) {
    await cache.addAll(missing);
  } else {
    for (const url of missing) await cache.add(url);
  }
}

async function removeStaleEntries() {
  const current = new Set(precacheUrls);
  const cache = await caches.open(cacheName);
  const stale = (await cache.keys()).filter((request) => !current.has(request.url));
  await Promise.all(stale.map((request) => cache.delete(request)));
}

async function cacheFirst(request: Request, url: string): Promise<Response> {
  const cache = await caches.open(cacheName);
  return (await cache.match(url)) ?? fetch(request);
}
