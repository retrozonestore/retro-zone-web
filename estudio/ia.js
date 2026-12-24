// Trabajador de IA: carga el modelo ISNet (Apache-2.0) y devuelve la máscara del objeto.
let ses = null, usingGPU = false;
const say = (t, d) => postMessage({ t, ...d });

function db() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('estudio-modelo', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('f');
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
}
async function cached(key) {
  try { const d = await db(); return await new Promise((ok, no) => { const q = d.transaction('f').objectStore('f').get(key); q.onsuccess = () => ok(q.result); q.onerror = no; }); } catch { return null; }
}
async function keep(key, v) {
  try { const d = await db(); d.transaction('f', 'readwrite').objectStore('f').put(v, key); } catch { /* sin espacio: se vuelve a bajar la próxima vez */ }
}

const T = new Uint8Array(128); 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c, i) => T[c.charCodeAt(0)] = i);
function b64(u) { // los datos del modelo viajan como texto base64
  let n = u.length; while (n && u[n - 1] < 43) n--; let e = 0; while (u[n - 1 - e] === 61) e++;
  const o = new Uint8Array(n / 4 * 3 - e);
  for (let i = 0, j = 0; i < n; i += 4) { const v = T[u[i]] << 18 | T[u[i + 1]] << 12 | T[u[i + 2]] << 6 | T[u[i + 3]]; o[j++] = v >> 16; o[j++] = v >> 8; o[j++] = v; }
  return o.buffer;
}
let got = 0, total = 1;
const PARTES = {"m/graph.bin": ["p/graph-0.bin"], "m/w0.bin": ["p/w0-0.bin", "p/w0-1.bin", "p/w0-2.bin", "p/w0-3.bin", "p/w0-4.bin", "p/w0-5.bin", "p/w0-6.bin", "p/w0-7.bin", "p/w0-8.bin", "p/w0-9.bin"], "m/w1.bin": ["p/w1-0.bin", "p/w1-1.bin", "p/w1-2.bin", "p/w1-3.bin", "p/w1-4.bin", "p/w1-5.bin", "p/w1-6.bin", "p/w1-7.bin", "p/w1-8.bin", "p/w1-9.bin"], "m/w2.bin": ["p/w2-0.bin", "p/w2-1.bin"], "ort/ort-wasm-simd-threaded.wasm": ["p/ort-wasm-simd-threaded-0.bin", "p/ort-wasm-simd-threaded-1.bin", "p/ort-wasm-simd-threaded-2.bin", "p/ort-wasm-simd-threaded-3.bin", "p/ort-wasm-simd-threaded-4.bin", "p/ort-wasm-simd-threaded-5.bin"], "ort/ort-wasm-simd-threaded.jsep.wasm": ["p/ort-wasm-simd-threaded-jsep-0.bin", "p/ort-wasm-simd-threaded-jsep-1.bin", "p/ort-wasm-simd-threaded-jsep-2.bin", "p/ort-wasm-simd-threaded-jsep-3.bin", "p/ort-wasm-simd-threaded-jsep-4.bin", "p/ort-wasm-simd-threaded-jsep-5.bin", "p/ort-wasm-simd-threaded-jsep-6.bin", "p/ort-wasm-simd-threaded-jsep-7.bin", "p/ort-wasm-simd-threaded-jsep-8.bin", "p/ort-wasm-simd-threaded-jsep-9.bin", "p/ort-wasm-simd-threaded-jsep-10.bin"]};
async function file(path) {
  const bs = []; for (const p of PARTES[path]) bs.push(await piece(p));
  return new Blob(bs).arrayBuffer();
}
async function piece(path) {
  const key = 'v2/' + path, c = null;
  if (c) { got += c.byteLength ; say('prog', { got, total }); return c; }
  const r = await fetch(path);
  if (!r.ok) throw new Error('No se pudo bajar ' + path + ' (' + r.status + ')');
  const chunks = []; let n = 0; const rd = r.body.getReader();
  for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; got += value.length; say('prog', { got, total }); }
  const u = new Uint8Array(n); let p = 0; for (const x of chunks) { u.set(x, p); p += x.length; }
  const d = u.buffer;
  return d;
}

async function load(gpu) {
  const info = await (await fetch('m/info.json')).json();
  const base = 'ort/ort-wasm-simd-threaded' + (gpu ? '.jsep' : '');
  got = 0; total = info.size + 1550853 + (gpu ? 21872216 : 11210254);
  if (!self.ort) importScripts(gpu ? 'ort/ort.webgpu.min.js' : 'ort/ort.wasm.min.js');
  ort.env.logLevel = 'error';
  ort.env.wasm.wasmPaths = { mjs: new URL(base + '.js', location.href).href, wasm: new URL(base + '.wasm', location.href).href };
  ort.env.wasm.wasmBinary = await file(base + '.wasm');
  const graph = new Uint8Array(await file('m/graph.bin'));
  // Los pesos viajan en 8 bits por canal; aquí vuelven a 32 bits.
  const out = new Float32Array(info.full / 4);
  let ti = 0, o = 0, left = null, len = 0;
  for (let i = 0; i < info.parts; i++) {
    const b = new Uint8Array(await file('m/w' + i + '.bin'));
    let u = b;
    if (len) { u = new Uint8Array(len + b.length); u.set(left); u.set(b, len); }
    let p = 0;
    while (ti < info.tab.length) {
      const [c, k] = info.tab[ti], need = c * 4 + c * k;
      if (p + need > u.length) break;
      const s = new Float32Array(u.slice(p, p + c * 4).buffer), q = new Int8Array(u.buffer, u.byteOffset + p + c * 4, c * k);
      for (let a = 0, j = 0; a < c; a++) { const f = s[a]; for (let e = 0; e < k; e++) out[o++] = q[j++] * f; }
      p += need; ti++;
    }
    left = u.slice(p); len = left.length;
  }
  say('step', { m: 'Preparando la IA…' });
  ses = await ort.InferenceSession.create(graph, {
    executionProviders: gpu ? ['webgpu', 'wasm'] : ['wasm'],
    externalData: [{ path: 'w.bin', data: new Uint8Array(out.buffer) }],
    extra: { session: { disable_prepacking: '1' } }
  });
  usingGPU = gpu;
}

onmessage = async ({ data: { id, rgba, n, gpu } }) => {
  try {
    if (!ses) {
      if (gpu) { try { gpu = !!(self.navigator.gpu && await navigator.gpu.requestAdapter()); } catch { gpu = false; } }
      await load(gpu);
    }
    say('step', { m: 'Quitando el fondo…' });
    const N = n * n, x = new Float32Array(N * 3), px = new Uint8Array(rgba);
    let mx = 1; for (let i = 0; i < N * 4; i++) if ((i & 3) !== 3 && px[i] > mx) mx = px[i];
    for (let i = 0; i < N; i++) { x[i] = px[i * 4] / mx - .5; x[N + i] = px[i * 4 + 1] / mx - .5; x[2 * N + i] = px[i * 4 + 2] / mx - .5; }
    const r = await ses.run({ input_image: new ort.Tensor('float32', x, [1, 3, n, n]) });
    const y = await Object.values(r)[0].getData();
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < N; i++) { const v = y[i]; if (v !== v) throw new Error('nan'); if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi - lo < 1e-4) throw new Error('vacio');
    const m = new Uint8Array(N), f = 255 / (hi - lo);
    for (let i = 0; i < N; i++) m[i] = (y[i] - lo) * f + .5;
    for (const k in r) r[k].dispose();
    postMessage({ t: 'mask', id, m: m.buffer, gpu: usingGPU }, [m.buffer]);
  } catch (e) { say('fail', { id, gpu: usingGPU || gpu, m: String(e && e.message || e) }); }
};
