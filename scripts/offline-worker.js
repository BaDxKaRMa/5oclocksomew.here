const scope = new URL(self.registration.scope);
const cachePrefix = `5oclock-offline:${scope.pathname}:`;
const cacheName = cachePrefix + offlineRelease.version;
const assets = new Map(offlineRelease.files.map(([path, integrity]) => [
  new URL(path, scope).pathname, new Request(new URL(path, scope), { integrity, cache: 'no-cache' }),
]));
const index = new URL('index.html', scope).pathname;
const smallPostcard = new URL('assets/golden-hour-760.webp', scope).pathname;
const largePostcards = new Set(['assets/golden-hour.webp', 'assets/golden-hour-1100.webp']
  .map(path => new URL(path, scope).pathname));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      // Every file must match this release before the worker can activate.
      await cache.addAll([...assets.values()]);
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
  })());
});

async function cachedAsset(path) {
  const cache = await caches.open(cacheName);
  const request = assets.get(path);
  return await cache.match(request, { ignoreVary: true }) ?? fetch(request);
}

async function loadPostcard(request) {
  try {
    const response = await fetch(request);
    if (response.ok) return response;
  } catch {
    // A sharp print is optional when the network is unavailable.
  }
  return cachedAsset(smallPostcard);
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin) return;

  const path = url.pathname === scope.pathname ? index : url.pathname;
  if (assets.has(path)) event.respondWith(cachedAsset(path));
  else if (largePostcards.has(path)) event.respondWith(loadPostcard(request));
});
