// Keeps the app on the device, so that it opens without a connection. vite.config.ts fills in the files and the version.
//
// A new version downloads in the background and starts after the last open page closes. Until then the old page keeps
// its own files, so nobody loses a text.
declare const self: ServiceWorkerGlobalScope;
declare const __FILES__: string[];
declare const __VERSION__: string;

const FILES = __FILES__;
const PREFIX = 'katharografo-';
const CACHE = PREFIX + __VERSION__;

async function store(cache: Cache, path: string): Promise<void> {
  // The name of an asset changes with its content, so a copy from an earlier version is still right.
  const isAsset = path.startsWith('/assets/');
  const known = isAsset ? await caches.match(path) : undefined;
  const response = known ?? (await fetch(path, { cache: isAsset ? 'default' : 'no-cache' }));
  // Browsers refuse to open a page from a stored redirect.
  if (!response.ok || response.redirected) throw new Error(`${path} answered ${response.status} at ${response.url}`);
  await cache.put(path, response);
}

async function storeAll(): Promise<void> {
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map(path => store(cache, path)));
}

async function removeOldVersions(): Promise<void> {
  const names = await caches.keys();
  await Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== CACHE).map(name => caches.delete(name)));
}

async function answer(path: string, request: Request): Promise<Response> {
  const cache = await caches.open(CACHE);
  // The browser can delete the cache when the device has little space.
  return (await cache.match(path)) ?? fetch(request);
}

/** Keeps the text that another app shares for app/offline.ts, and opens the page. The text does not go to the server. */
async function receiveShare(request: Request): Promise<Response> {
  const text = (await request.formData()).get('text');
  if (typeof text === 'string') await (await caches.open('shared')).put('/shared', new Response(text));
  return Response.redirect('/?shared', 303);
}

self.addEventListener('install', event => event.waitUntil(storeAll()));
self.addEventListener('activate', event => event.waitUntil(removeOldVersions()));
self.addEventListener('fetch', event => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  // The host serves /accuracy.html as /accuracy, and /index.html as /.
  const path = pathname.replace(/(?:index)?\.html$/, '');
  if (request.method === 'POST' && origin === self.location.origin && path === '/share') {
    event.respondWith(receiveShare(request));
    return;
  }
  if (request.method !== 'GET' || origin !== self.location.origin || !FILES.includes(path)) return;
  event.respondWith(answer(path, request));
});
