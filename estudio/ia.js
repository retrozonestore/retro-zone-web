// Trabajador de IA. Dos trabajos:
//  - máscara: ISNet (Apache-2.0) encuentra el objeto principal.
//  - toque: MobileSAM (Apache-2.0) encuentra la pieza que la persona toca.
const say = (t, d) => postMessage({ t, ...d });
let got = 0, total = 1;

const PARTES = {"m/graph.bin": ["p/m-graph-0.bin"], "m/w0.bin": ["p/m-w0-0.bin", "p/m-w0-1.bin", "p/m-w0-2.bin", "p/m-w0-3.bin", "p/m-w0-4.bin", "p/m-w0-5.bin", "p/m-w0-6.bin", "p/m-w0-7.bin", "p/m-w0-8.bin", "p/m-w0-9.bin"], "m/w1.bin": ["p/m-w1-0.bin", "p/m-w1-1.bin", "p/m-w1-2.bin", "p/m-w1-3.bin", "p/m-w1-4.bin", "p/m-w1-5.bin", "p/m-w1-6.bin", "p/m-w1-7.bin", "p/m-w1-8.bin", "p/m-w1-9.bin"], "m/w2.bin": ["p/m-w2-0.bin", "p/m-w2-1.bin"], "s/dec-g.bin": ["p/s-dec-g-0.bin"], "s/dec-w.bin": ["p/s-dec-w-0.bin", "p/s-dec-w-1.bin", "p/s-dec-w-2.bin"], "s/enc-g.bin": ["p/s-enc-g-0.bin"], "s/enc-w.bin": ["p/s-enc-w-0.bin", "p/s-enc-w-1.bin", "p/s-enc-w-2.bin", "p/s-enc-w-3.bin"], "ort/ort-wasm-simd-threaded.wasm": ["p/ort-ort-wasm-simd-threaded-0.bin", "p/ort-ort-wasm-simd-threaded-1.bin", "p/ort-ort-wasm-simd-threaded-2.bin", "p/ort-ort-wasm-simd-threaded-3.bin", "p/ort-ort-wasm-simd-threaded-4.bin", "p/ort-ort-wasm-simd-threaded-5.bin"], "ort/ort-wasm-simd-threaded.jsep.wasm": ["p/ort-ort-wasm-simd-threaded-jsep-0.bin", "p/ort-ort-wasm-simd-threaded-jsep-1.bin", "p/ort-ort-wasm-simd-threaded-jsep-2.bin", "p/ort-ort-wasm-simd-threaded-jsep-3.bin", "p/ort-ort-wasm-simd-threaded-jsep-4.bin", "p/ort-ort-wasm-simd-threaded-jsep-5.bin", "p/ort-ort-wasm-simd-threaded-jsep-6.bin", "p/ort-ort-wasm-simd-threaded-jsep-7.bin", "p/ort-ort-wasm-simd-threaded-jsep-8.bin", "p/ort-ort-wasm-simd-threaded-jsep-9.bin", "p/ort-ort-wasm-simd-threaded-jsep-10.bin"]};
async function file(path) {
  const bs = []; for (const p of PARTES[path]) { const r = await fetch(p); if (!r.ok) throw new Error('No se pudo bajar ' + p + ' (' + r.status + ')'); const b = await r.blob(); bs.push(b); got += b.size; say('prog', { got, total }); }
  return new Blob(bs).arrayBuffer();
}
const info = async p => (await fetch(p)).json(), EXT = '.bin', K = 1;
async function runtime(gpu) {
  const base = 'ort/ort-wasm-simd-threaded' + (gpu ? '.jsep' : '');
  importScripts(gpu ? 'ort/ort.webgpu.min.js' : 'ort/ort.wasm.min.js');
  ort.env.wasm.wasmPaths = { mjs: new URL(base + '.js', location.href).href, wasm: new URL(base + '.wasm', location.href).href };
  ort.env.wasm.wasmBinary = await file(base + '.wasm');
}
/*</io>*/

let up = null;
const boot = gpu => up ||= runtime(gpu).then(() => { ort.env.logLevel = 'error'; });
// Los pesos viajan en 8 bits por canal; aquí vuelven a 32 bits.
async function model(graph, parts, I, gpu) {
  const g = new Uint8Array(await file(graph)), out = new Float32Array(I.full / 4); let ti = 0, o = 0, left = null, len = 0;
  for (const path of parts) {
    const b = new Uint8Array(await file(path)); let u = b, p = 0;
    if (len) { u = new Uint8Array(len + b.length); u.set(left); u.set(b, len); }
    while (ti < I.tab.length) {
      const [c, k] = I.tab[ti], need = c * 4 + c * k; if (p + need > u.length) break;
      const s = new Float32Array(u.slice(p, p + c * 4).buffer), q = new Int8Array(u.buffer, u.byteOffset + p + c * 4, c * k);
      for (let a = 0, j = 0; a < c; a++) { const f = s[a]; for (let e = 0; e < k; e++) out[o++] = q[j++] * f; }
      p += need; ti++;
    }
    left = u.slice(p); len = left.length;
  }
  return ort.InferenceSession.create(g, { executionProviders: gpu ? ['webgpu', 'wasm'] : ['wasm'], externalData: [{ path: 'w.bin', data: new Uint8Array(out.buffer) }], extra: { session: { disable_prepacking: '1' } } });
}

let ses = null, onGPU = false;
async function mascara({ id, rgba, n, gpu }) {
  if (!ses) {
    if (gpu) { try { gpu = !!(self.navigator.gpu && await navigator.gpu.requestAdapter()); } catch { gpu = false; } }
    const I = await info('m/info.json'); got = 0; total = (I.size + 1550853) * K + (gpu ? 21872216 : 11210254);
    await boot(gpu); ses = await model('m/graph' + EXT, Array.from({ length: I.parts }, (_, i) => 'm/w' + i + EXT), I, gpu); onGPU = gpu;
  }
  say('step', { m: 'Quitando el fondo…' });
  const N = n * n, x = new Float32Array(N * 3), px = new Uint8Array(rgba);
  let mx = 1; for (let i = 0; i < N * 4; i++) if ((i & 3) !== 3 && px[i] > mx) mx = px[i];
  for (let i = 0; i < N; i++) { x[i] = px[i * 4] / mx - .5; x[N + i] = px[i * 4 + 1] / mx - .5; x[2 * N + i] = px[i * 4 + 2] / mx - .5; }
  const r = await ses.run({ input_image: new ort.Tensor('float32', x, [1, 3, n, n]) }), y = await Object.values(r)[0].getData();
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < N; i++) { const v = y[i]; if (v !== v) throw new Error('nan'); if (v < lo) lo = v; if (v > hi) hi = v; }
  if (hi - lo < 1e-4) throw new Error('vacio');
  const m = new Uint8Array(N), f = 255 / (hi - lo); for (let i = 0; i < N; i++) m[i] = (y[i] - lo) * f + .5;
  for (const k in r) r[k].dispose();
  postMessage({ t: 'mask', id, m: m.buffer, gpu: onGPU }, [m.buffer]);
}

let enc = null, dec = null, emb = null, who = null;
async function mirar({ id, rgba, w, h, key }) { // la IA "mira" la foto una vez; después cada toque es casi inmediato
  if (!enc) {
    const I = await info('s/info.json'); got = 0; total = (I.enc.g + I.enc.size + I.dec.g + I.dec.size) * K + 11210254;
    await boot(false); enc = await model('s/enc-g' + EXT, ['s/enc-w' + EXT], I.enc); dec = await model('s/dec-g' + EXT, ['s/dec-w' + EXT], I.dec);
  }
  say('step', { m: 'Mirando la foto…' });
  const N = 1024 * 1024, x = new Float32Array(N * 3), px = new Uint8Array(rgba), M = [123.675, 116.28, 103.53], S = [58.395, 57.12, 57.375];
  for (let c = 0; c < 3; c++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) x[c * N + j * 1024 + i] = (px[(j * w + i) * 4 + c] - M[c]) / S[c];
  emb = (await enc.run({ x: new ort.Tensor('float32', x, [1, 3, 1024, 1024]) })).emb; who = key;
  postMessage({ t: 'ok', id });
}
async function toque({ id, pts, key }) {
  if (!emb || who !== key) return postMessage({ t: 'ok', id, miss: true });
  const n = pts.length + 1, p = new Float32Array(n * 2), l = new Float32Array(n).fill(1); pts.forEach((q, i) => p.set(q, i * 2)); l[n - 1] = -1;
  const r = await dec.run({ emb, pts: new ort.Tensor('float32', p, [1, n, 2]), lab: new ort.Tensor('float32', l, [1, n]) }), y = r.m.data, u = new Uint8Array(y.length);
  for (let i = 0; i < y.length; i++) u[i] = 255 / (1 + Math.exp(-y[i])) + .5;
  postMessage({ t: 'ok', id, m: u.buffer, iou: [...r.iou.data] }, [u.buffer]);
}

onmessage = async ({ data }) => {
  if (data.asset) return;
  try { await (data.op === 'mirar' ? mirar : data.op === 'toque' ? toque : mascara)(data); }
  catch (e) { say('fail', { id: data.id, gpu: onGPU || !!data.gpu, m: String(e && e.message || e) }); }
};
