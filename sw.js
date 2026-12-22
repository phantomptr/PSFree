// Offline cache for browsers without Application Cache.
// The manifest is the single source of truth for what gets cached.
const CACHE_PREFIX = 'phantomptr-psfree-';
const MANIFEST_URL = './PSFree.manifest';

async function buildCache() {
  const response = await fetch(MANIFEST_URL, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`manifest request failed: ${response.status}`);
  }

  const text = await response.text();
  const hash = (text.match(/^# hash: ([0-9a-f]+)/m) || [])[1] || String(Date.now());
  const cacheName = CACHE_PREFIX + hash;
  const entries = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') &&
      !['CACHE MANIFEST', 'CACHE:', 'NETWORK:', '*'].includes(line));

  const cache = await caches.open(cacheName);
  await cache.addAll(entries.map((entry) => './' + entry));

  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== cacheName)
      .map((name) => caches.delete(name))
  );

  return cacheName;
}

self.addEventListener('install', (event) => {
  event.waitUntil(buildCache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function reply(event, data) {
  const port = event.ports && event.ports[0];
  if (port) {
    port.postMessage(data);
  } else if (event.source) {
    event.source.postMessage(data);
  }
}

self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'refresh-cache') {
    return;
  }

  event.waitUntil(
    buildCache()
      .then((cacheName) => {
        reply(event, { type: 'cache-refreshed', cache: cacheName });
      })
      .catch((error) => {
        reply(event, { type: 'cache-error', message: String(error) });
      })
  );
});

function isAppShell(request, url) {
  if (request.mode === 'navigate') {
    return true;
  }
  return /\.(html|js|mjs|css)$/.test(url.pathname);
}

async function putInCache(request, response) {
  try {
    const names = await caches.keys();
    const name = names.filter((n) => n.startsWith(CACHE_PREFIX)).sort().pop();
    if (name) {
      const cache = await caches.open(name);
      await cache.put(request, response);
    }
  } catch (error) {
    // Cache writes are best effort.
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  // Always check the manifest online so cache updates are visible.
  if (url.pathname.endsWith('/PSFree.manifest')) {
    event.respondWith(fetch(request).catch(() => caches.match(request)));
    return;
  }

  // Keep the page shell fresh when online, and fall back to the offline cache
  // when the network is unavailable.
  if (isAppShell(request, url)) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request);
        if (fresh && fresh.ok) {
          await putInCache(request, fresh.clone());
        }
        return fresh;
      } catch (error) {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) {
          return cached;
        }
        if (request.mode === 'navigate') {
          const fallback = await caches.match('./index.html', { ignoreSearch: true });
          if (fallback) {
            return fallback;
          }
        }
        throw error;
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) {
      return cached;
    }

    try {
      return await fetch(request);
    } catch (error) {
      if (request.mode === 'navigate') {
        const fallback = await caches.match('./index.html', { ignoreSearch: true });
        if (fallback) {
          return fallback;
        }
      }
      throw error;
    }
  })());
});
