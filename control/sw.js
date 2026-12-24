// Guarda la app en el teléfono para que abra sin internet. Lo arma tool/compilar.sh: no editar en build/.
'use strict';
const V = '8bfc23c114b7', MOTOR = '4d35714800b9266b6693a58e1225ecd7e9e45ed7', ARCHIVOS = {"assets/AssetManifest.bin": "1e0d1166216ffa31fb5883806994c58d9dfa9d5e7cf9208757de5417241e4e4d", "assets/AssetManifest.bin.json": "f2fd3ad1e49392b775277b2338449fe9f9c4760d8be2e2ad267c01e948c8f645", "assets/FontManifest.json": "cd7e03645bc44b2dd47b7cb626f51c4ecbf55a197ab77241628b47ac165fbe21", "assets/assets/coordinadora.png": "0cc5b2427fa566e6b35b7c907c0d8a4b10ed31016e4ee9647e4bbbdbb52dff4d", "assets/assets/inter.png": "c149d9f6a9640b936308259b632e39f3e7db0247bb30e01ae61cb12bda3aa659", "assets/fonts/MaterialIcons-Regular.otf": "e15eeeda0c6df9bf7621d62b1b11dcf94f9a85de6e06009031457655a6707ae4", "assets/packages/cupertino_icons/assets/CupertinoIcons.ttf": "9d8d1c5ec8089b5396386bd145d98f128749144ed62bccd1d111464bdda59fd0", "assets/packages/material_ui/shaders/ink_sparkle.frag": "2dca5ab93d4ec29e963f996f3916320ba60825e9537dfb149a68008c7a16b026", "assets/shaders/ink_sparkle.frag": "2dca5ab93d4ec29e963f996f3916320ba60825e9537dfb149a68008c7a16b026", "assets/shaders/stretch_effect.frag": "ab412f07a5b9b50b67a885b24dbe16929738ae28630407d6490c924caf0a3220", "favicon.png": "193e0469be8716b682895a4f44de2f5c17e385a95825334b3d16b9429291516d", "flutter_bootstrap.js": "d88b4c6a4f9b362b80983d39161fdd44f5c39834c64c719c1c5655f3827f000d", "icons/Icon-192.png": "6ffbdef9277f321ecefab5e4bf67abb6cf506364861b7dabe42860b167bd7063", "icons/Icon-512.png": "36928b93d6298da45559171613653e474c51aff0e76032bcb849e3ef7346ad83", "icons/Icon-maskable-192.png": "6ffbdef9277f321ecefab5e4bf67abb6cf506364861b7dabe42860b167bd7063", "icons/Icon-maskable-512.png": "36928b93d6298da45559171613653e474c51aff0e76032bcb849e3ef7346ad83", "icons/apple-touch-icon.png": "b36d18d7e0b2b86f4437fb15ba54c76693f61bd5247bb9b1beba6d21100bbb41", "index.html": "d2039ca075ced157413e06805fc4273b2de35cc454af23e308f83dab0430e420", "main.dart.js": "c6e5ac7441fa82355292fbc7cf67be067202693e92a3d921755f9ad0c535fef8", "manifest.json": "21aa871af2c9d2ec6ad223879a710a61f461b8f86b236556549f1809dfc5445a"};
const PRE = 'rz-control-', CACHE = PRE + V, FUERA = PRE + 'fuera';
const BASE = new URL('./', self.location).pathname;
const TIPOS = {html:'text/html; charset=utf-8', js:'text/javascript; charset=utf-8', json:'application/json', png:'image/png', otf:'font/otf', ttf:'font/ttf'};
const huella = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');

// Baja la versión completa y revisa cada archivo. Si algo no cuadra, se queda la versión anterior.
self.addEventListener('install', e => e.waitUntil((async () => {
  const viejos = (await caches.keys()).filter(k => k.startsWith(PRE) && k !== FUERA);
  const nuevo = await caches.open(CACHE);
  await Promise.all(Object.entries(ARCHIVOS).map(async ([ruta, h]) => {
    for (const k of viejos) {
      const r = await (await caches.open(k)).match(BASE + ruta);
      if (r && await huella(await r.clone().arrayBuffer()) === h) { if (k !== CACHE) await nuevo.put(BASE + ruta, r); return; }
    }
    const r = await fetch(BASE + ruta + '?v=' + h.slice(0, 12), {cache:'reload'});
    if (!r.ok) throw new Error(ruta + ' ' + r.status);
    const b = await r.arrayBuffer();
    if (await huella(b) !== h) throw new Error(ruta + ' no coincide');
    await nuevo.put(BASE + ruta, new Response(b, {headers:{'Content-Type': TIPOS[ruta.split('.').pop()] || 'application/octet-stream'}}));
  }));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PRE) && k !== CACHE && k !== FUERA) await caches.delete(k);
  const f = await caches.open(FUERA);
  for (const q of await f.keys()) if ((q.url.includes('/flutter-canvaskit/') && !q.url.includes(MOTOR)) || (q.url.includes('?leer=') && !q.url.endsWith('?leer=' + LEER))) await f.delete(q);
  await self.clients.claim();
})()));

// Piezas de Google que nunca cambian (motor de la app, Firebase y letras): se guardan la primera vez.
const fija = u => (u.hostname === 'www.gstatic.com' && /^\/(flutter-canvaskit|firebasejs)\//.test(u.pathname)) || u.hostname === 'fonts.gstatic.com';
async function deFuera(url, req) {
  const c = await caches.open(FUERA), ya = await c.match(url, {ignoreVary:true});
  if (ya) return ya;
  const r = await fetch(req || new Request(url, {mode:'cors', credentials:'omit'}));
  if (r.ok && r.type === 'cors') await c.put(url, r.clone());
  return r;
}

const LEER = '1';
async function lector(u) {
  const c = await caches.open(FUERA), k = u.origin + u.pathname + '?leer=' + LEER, ya = await c.match(k);
  if (ya) return ya;
  const r = await fetch(k, {cache:'reload'});
  if (r.ok) await c.put(k, r.clone());
  return r;
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (fija(u)) { e.respondWith(deFuera(u.href, e.request)); return; }
  if (u.origin !== self.location.origin || !u.pathname.startsWith(BASE)) return;
  // Los lectores de guías pesan 7 MB: se guardan solo cuando se usan. Si cambian de versión, cambiar LEER.
  if (u.pathname.startsWith(BASE + 'leer/')) { e.respondWith(lector(u)); return; }
  const ruta = e.request.mode === 'navigate' ? 'index.html' : (u.search ? '' : decodeURIComponent(u.pathname.slice(BASE.length)));
  if (!(ruta in ARCHIVOS)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(BASE + ruta)).then(r => r || fetch(e.request)));
});

self.addEventListener('message', e => {
  if (Array.isArray(e.data && e.data.guardar)) e.waitUntil(Promise.all(e.data.guardar.filter(x => { try { return fija(new URL(x)); } catch (_) { return false; } }).map(x => deFuera(x).catch(() => {}))));
});
