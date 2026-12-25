// Primero lo guardado en el aparato; si no está, internet.
const V = 'estudio-v4';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('estudio-v') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.cache === 'no-cache' || new URL(e.request.url).origin !== location.origin) return;
  // La página: primero internet (para recibir mejoras), y si no hay en 3 segundos, la guardada.
  if (e.request.mode === 'navigate') return e.respondWith(caches.open(V).then(async c => {
    const old = await c.match('./'), net = fetch(e.request).then(r => { if (r.ok && new URL(r.url).pathname.endsWith('/')) c.put('./', r.clone()); return r; });
    if (!old) return net;
    return Promise.race([net.catch(() => old), new Promise(k => setTimeout(() => k(old), 3000))]);
  }));
  e.respondWith(caches.open(V).then(async c => await c.match(e.request, { ignoreSearch: true }) || fetch(e.request)));
});
