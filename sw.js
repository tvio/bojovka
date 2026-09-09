const CACHE = 'bojovka-shell-v2';
const ROOT = new URL('./', self.location).href;
const FILES = ['index.html','src/app.js','src/core.js','src/editor.js','src/style.css','vendor/leaflet.js','vendor/leaflet.css','vendor/js-yaml.mjs','games/lucni-stezka.yaml'];
self.addEventListener('install',event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(file => new URL(file,ROOT).href)))));
self.addEventListener('activate',event => event.waitUntil(Promise.all([caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('bojovka-shell-') && key !== CACHE).map(key => caches.delete(key)))),self.clients.claim()])));
self.addEventListener('fetch',event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(ROOT)) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match(new URL('index.html',ROOT).href)));
    return;
  }
  const relative = url.href.slice(ROOT.length);
  if (!FILES.includes(relative) && !/^games\/[a-z0-9-]+\.yaml$/.test(relative)) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    if (relative.startsWith('games/')) {
      try { const response = await fetch(event.request); if (response.ok) await cache.put(event.request,response.clone()); return response; }
      catch { return await cache.match(event.request) || Response.error(); }
    }
    return await cache.match(event.request) || fetch(event.request);
  }));
});
