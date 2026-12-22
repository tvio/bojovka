// Network-first: online loads always get the current files from the server,
// the cache is only a fallback when offline or when the network is too slow.
const CACHE = 'bojovka-shell-v8';
const NETWORK_TIMEOUT_MS = 4000;
const ROOT = new URL('./', self.location).href;
const FILES = ['index.html','admin.html','hra/index.html','admin/index.html','hra/manifest.webmanifest','admin/manifest.webmanifest','icons/bojovka.svg','icons/bojovka-admin.svg','icons/bojovka-192.png','icons/bojovka-admin-192.png','src/app.js','src/home.js','src/core.js','src/editor.js','src/draft.js','src/style.css','vendor/leaflet.js','vendor/leaflet.css','vendor/js-yaml.mjs','games/lucni-stezka.yaml'];
const fresh = url => fetch(url, { cache: 'no-cache' }); // revalidate, never trust the HTTP cache blindly

self.addEventListener('install', event => event.waitUntil(
  caches.open(CACHE)
    .then(cache => Promise.all(FILES.map(async file => { const url = new URL(file, ROOT).href, res = await fresh(url); if (!res.ok) throw new Error(url); await cache.put(url, res); })))
    .then(() => self.skipWaiting()) // a new version takes over without closing old tabs
));
self.addEventListener('activate', event => event.waitUntil(Promise.all([
  caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('bojovka-shell-') && key !== CACHE).map(key => caches.delete(key)))),
  self.clients.claim(),
])));

async function networkFirst(url, cacheKey) {
  const cache = await caches.open(CACHE);
  const network = fresh(url).then(async res => { if (res.ok) await cache.put(cacheKey, res.clone()); return res; });
  network.catch(() => {});
  try {
    const res = await Promise.race([network, new Promise(resolve => setTimeout(resolve, NETWORK_TIMEOUT_MS))]);
    if (res) return res;
  } catch {}
  return await cache.match(cacheKey) || network.catch(() => Response.error());
}

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(ROOT)) return;
  // Offline navigation falls back to the cached page of the same app: player hra/, organizer admin/, or a redirect page.
  if (event.request.mode === 'navigate') {
    const page = url.href.slice(ROOT.length).split(/[?#]/)[0];
    const fallback = page.startsWith('admin/') ? 'admin/index.html' : page.startsWith('hra/') ? 'hra/index.html' : page === 'admin.html' ? 'admin.html' : 'index.html';
    event.respondWith(networkFirst(url.href, new URL(fallback, ROOT).href)); return;
  }
  const relative = url.pathname.slice(new URL(ROOT).pathname.length);
  // games/index.json is generated at deployment, so it is cached when fetched instead of at install.
  if (!FILES.includes(relative) && !/^games\/([a-z0-9-]+\.yaml|index\.json)$/.test(relative)) return;
  event.respondWith(networkFirst(url.href, new URL(relative, ROOT).href));
});
