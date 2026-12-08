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

// Old fingerprinted assets kept for open tabs are listed here, so each
// activation keeps only the previous build's leftovers, never an ever-growing
// pile from every release.
const RETAINED_LIST_CACHE = 'ffc-retained-assets';
const RETAINED_LIST_KEY = '/__ffc-retained-assets__';

const readRetained = async (): Promise<Set<string>> => {
  try {
    const response = await (await caches.open(RETAINED_LIST_CACHE)).match(RETAINED_LIST_KEY);
    const urls: unknown = response ? await response.json() : [];
    return new Set(Array.isArray(urls) ? urls.filter((url): url is string => typeof url === 'string') : []);
  } catch {
    return new Set();
  }
};

const writeRetained = async (urls: string[]) => {
  const cache = await caches.open(RETAINED_LIST_CACHE);
  await cache.put(RETAINED_LIST_KEY, new Response(JSON.stringify(urls), { headers: { 'Content-Type': 'application/json' } }));
};

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.length === 0) {
      await precache.activate(event);
      await writeRetained([]);
    } else {
      // Workbox normally removes all entries missing from the new manifest.
      // Open documents may still need to import a chunk from the previous
      // build, so keep those for now; anything retained by an earlier
      // activation (two or more builds old) is removed.
      const cache = await caches.open(precache.strategy.cacheName);
      const currentKeys = new Set(precache.getURLsToCacheKeys().values());
      const previouslyRetained = await readRetained();
      const retained: string[] = [];
      await Promise.all((await cache.keys()).map(async (request) => {
        if (currentKeys.has(request.url)) return;
        if (isVersionedAsset(new URL(request.url)) && !previouslyRetained.has(request.url)) {
          retained.push(request.url);
          return;
        }
        await cache.delete(request);
      }));
      await writeRetained(retained);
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
    // Match on the URL alone: precached responses were stored from a plain
    // request, so the page's own request headers (Vary) must not block a hit.
    return (await cache.match(request.url, { ignoreVary: true })) ?? fetch(request);
  },
);

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});
