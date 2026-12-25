// Guarda la app completa en el aparato para que abra sin internet.
// Con cada cambio en la app hay que cambiar V (lo hace publicar.sh): la versión nueva entra la próxima vez que se abra.
const V = 'editor-7033447a19', FILES = ['./', 'app.js', 'brain.js', 'engine.js', 'color.js', 'fx.js', 'mediabunny.min.mjs', 'aac.mjs', 'manifest.webmanifest', 'icono.png', 'icono-512.png', 'f/abril-fatface.woff2', 'f/anton.woff2', 'f/archivo-black.woff2', 'f/bebas-neue.woff2', 'f/caveat.woff2', 'f/figtree.woff2', 'f/great-vibes.woff2', 'f/monoton.woff2', 'f/pacifico.woff2', 'f/permanent-marker.woff2', 'f/playfair-display.woff2', 'f/playfair-italic.woff2', 'f/poppins.woff2', 'f/vt323.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('editor-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true }) || fetch(e.request)));
});
