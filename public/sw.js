const CACHE = 'tiengtrung-v3';
const SHELL = ['./','style.css','config.js','app.js','features.js','sync.js','hsk.json','manifest.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(async c => {
  await c.addAll(SHELL);
  const html = await (await c.match('./')).text();
  await c.addAll([...html.matchAll(/src="(https:[^"]+)"/g)].map(m => m[1]));
}).then(() => self.skipWaiting())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), own = url.origin === location.origin;
  if (e.request.method !== 'GET' || !(own || /cdnjs|jsdelivr/.test(url.host))) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(e.request);
    if (hit && !own) return hit;
    try {
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    } catch { return hit || Response.error(); }
  })());
});
