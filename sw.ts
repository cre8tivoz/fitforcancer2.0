/// <reference lib="webworker" />

import { cleanupOutdatedCaches, PrecacheController, PrecacheRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Parameters<PrecacheController['addToCacheList']>[0];
};

const precache = new PrecacheController();
precache.addToCacheList(self.__WB_MANIFEST);
self.addEventListener('install', precache.install);
cleanupOutdatedCaches();

// Only immutable Vite assets can be shared across builds. In particular,
// old HTML and the excluded admin module must never be served by the fallback.
const isVersionedAsset = ({ origin, pathname, search }: URL) =>
  origin === self.location.origin && !search
  && /^\/assets\/[^/]+-[\w-]{8}\.(?:js|css|ico|png|svg|jpg|webp|woff2)$/.test(pathname)
  && !pathname.startsWith('/assets/BaselinePage-');

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.length === 0) {
      await precache.activate(event);
    } else {
      // Workbox normally removes all entries missing from the new manifest.
      // Open documents may still need to import a chunk from an older build.
      const cache = await caches.open(precache.strategy.cacheName);
      const currentKeys = new Set(precache.getURLsToCacheKeys().values());
      await Promise.all((await cache.keys())
        .filter((request) => !currentKeys.has(request.url) && !isVersionedAsset(new URL(request.url)))
        .map((request) => cache.delete(request)));
    }
    await self.clients.claim();
  })());
});

// Register current assets and the current app shell before the old-asset
// fallback. API requests and admin navigations still go to the network.
registerRoute(new PrecacheRoute(precache));
registerRoute(new NavigationRoute(precache.createHandlerBoundToURL('/index.html'), {
  denylist: [/^\/api\//, /^\/baseline(?:\/|$)/],
}));
registerRoute(
  ({ url }) => isVersionedAsset(url),
  async ({ request }) => {
    const cache = await caches.open(precache.strategy.cacheName);
    return (await cache.match(request)) ?? fetch(request);
  },
);

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});
