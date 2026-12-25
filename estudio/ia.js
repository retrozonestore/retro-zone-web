// Trabajador de IA. Precisión antes que velocidad, foto por foto:
//  1. ubicar: ISNet marca lo que resalta y MobileSAM propone todas las piezas completas; se escoge el objeto por forma, seguridad y ubicación.
//  2. afinar: se vuelve a mirar SOLO la zona del objeto, de cerca, con los dos modelos, y se arma el borde final.
//  3. toque: pieza que la persona señala con el dedo o con un marco.
// Modelos: ISNet y MobileSAM (los dos Apache-2.0).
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


let ses = null, enc = null, dec = null, emb = null, who = null, onGPU = false;
async function cargar(gpu) {
  if (ses) return;
  if (gpu) { try { gpu = !!(self.navigator.gpu && await navigator.gpu.requestAdapter()); } catch { gpu = false; } }
  const I = await info('m/info.json'), J = await info('s/info.json');
  got = 0; total = (I.size + 1550853 + J.enc.g + J.enc.size + J.dec.g + J.dec.size) * K + (gpu ? 21872216 : 11210254);
  await boot(gpu);
  const e = await model('s/enc-g' + EXT, ['s/enc-w' + EXT], J.enc), d = await model('s/dec-g' + EXT, ['s/dec-w' + EXT], J.dec);
  const m = await model('m/graph' + EXT, Array.from({ length: I.parts }, (_, i) => 'm/w' + i + EXT), I, gpu);
  enc = e; dec = d; ses = m; onGPU = gpu;
}

/* ---------- modelos ---------- */
async function isnet(rgba, n) {
  const N = n * n, x = new Float32Array(N * 3), px = new Uint8Array(rgba); let mx = 1;
  for (let i = 0; i < N * 4; i++) if ((i & 3) !== 3 && px[i] > mx) mx = px[i];
  for (let i = 0; i < N; i++) { x[i] = px[i * 4] / mx - .5; x[N + i] = px[i * 4 + 1] / mx - .5; x[2 * N + i] = px[i * 4 + 2] / mx - .5; }
  const r = await ses.run({ input_image: new ort.Tensor('float32', x, [1, 3, n, n]) }), y = Float32Array.from(await Object.values(r)[0].getData());
  for (const k in r) r[k].dispose();
  let hi = 0; for (let i = 0; i < N; i++) { if (y[i] !== y[i]) throw new Error('nan'); if (y[i] > hi) hi = y[i]; }
  if (onGPU && hi < 1e-3) throw new Error('vacio');
  return y;
}
async function mirada(rgba, w, h) {
  const N = 1048576, x = new Float32Array(N * 3), px = new Uint8Array(rgba), M = [123.675, 116.28, 103.53], S = [58.395, 57.12, 57.375];
  for (let c = 0; c < 3; c++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) x[c * N + j * 1024 + i] = (px[(j * w + i) * 4 + c] - M[c]) / S[c];
  return (await enc.run({ x: new ort.Tensor('float32', x, [1, 3, 1024, 1024]) })).emb;
}
async function piezas(e, pts, box) { // pts y box en la escala de 1024; devuelve 4 máscaras de 256×256 (logits) y su seguridad
  const P = pts.flat(), L = pts.map(() => 1); if (box) { P.push(...box); L.push(2, 3); } else { P.push(0, 0); L.push(-1); }
  const r = await dec.run({ emb: e, pts: new ort.Tensor('float32', Float32Array.from(P), [1, L.length, 2]), lab: new ort.Tensor('float32', Float32Array.from(L), [1, L.length]) });
  return { y: r.m.data, iou: [...r.iou.data] };
}

/* ---------- geometría de máscaras ---------- */
function partes(b, w, h) { // pedazos conectados
  const l = new Int32Array(w * h), A = [0], st = []; let n = 0;
  for (let s = 0; s < l.length; s++) if (b[s] && !l[s]) { n++; let a = 0; l[s] = n; st.push(s); while (st.length) { const i = st.pop(), x = i % w; a++; if (x && b[i - 1] && !l[i - 1]) { l[i - 1] = n; st.push(i - 1); } if (x < w - 1 && b[i + 1] && !l[i + 1]) { l[i + 1] = n; st.push(i + 1); } if (i >= w && b[i - w] && !l[i - w]) { l[i - w] = n; st.push(i - w); } if (i < l.length - w && b[i + w] && !l[i + w]) { l[i + w] = n; st.push(i + w); } } A[n] = a; }
  return { l, A, n };
}
function solido(b, w, h) { // el pedazo más grande, sin huecos
  const { l, A, n } = partes(b, w, h); if (!n) return null; let j = 1, sum = 0; for (let i = 1; i <= n; i++) { sum += A[i]; if (A[i] > A[j]) j = i; }
  const f = new Uint8Array(w * h).fill(1), st = []; const go = i => { if (f[i] && l[i] !== j) { f[i] = 0; st.push(i); } };
  for (let x = 0; x < w; x++) { go(x); go((h - 1) * w + x); } for (let y = 0; y < h; y++) { go(y * w); go(y * w + w - 1); }
  while (st.length) { const i = st.pop(), x = i % w; if (x) go(i - 1); if (x < w - 1) go(i + 1); if (i >= w) go(i - w); if (i < f.length - w) go(i + w); }
  let a = 0; for (const v of f) a += v; return { f, a, frag: A[j] / sum };
}
function forma(f, w, h) { // área de la envolvente y del rectángulo inclinado más pequeño
  const P = []; for (let y = 0; y < h; y++) { let a = -1, b = -1; for (let x = 0; x < w; x++) if (f[y * w + x]) { if (a < 0) a = x; b = x; } if (a >= 0) P.push([a, y], [a, y + 1], [b + 1, y], [b + 1, y + 1]); }
  P.sort((p, q) => p[0] - q[0] || p[1] - q[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = L => { const H = []; for (const p of L) { while (H.length > 1 && cr(H.at(-2), H.at(-1), p) <= 0) H.pop(); H.push(p); } H.pop(); return H; };
  const H = [...half(P), ...half([...P].reverse())]; let A = 0, R = Infinity;
  H.forEach((p, i) => { const q = H[(i + 1) % H.length]; A += p[0] * q[1] - q[0] * p[1]; const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / d, uy = (q[1] - p[1]) / d; let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const [x, y] of H) { const u = x * ux + y * uy, v = -x * uy + y * ux; a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, v); e = Math.max(e, v); } R = Math.min(R, (b - a) * (e - c)); });
  return { env: Math.max(1, Math.abs(A) / 2), rec: Math.max(1, R) };
}
function dist(b, w, h) { // distancia de cada punto al más cercano con b = 0
  const d = new Float32Array(w * h), D = 1.4142; for (let i = 0; i < d.length; i++) d[i] = b[i] ? 1e6 : 0;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (d[i]) { let v = d[i]; if (x) v = Math.min(v, d[i - 1] + 1); if (y) { v = Math.min(v, d[i - w] + 1); if (x) v = Math.min(v, d[i - w - 1] + D); if (x < w - 1) v = Math.min(v, d[i - w + 1] + D); } d[i] = v; }
  for (let y = h - 1, i = w * h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) if (d[i]) { let v = d[i]; if (x < w - 1) v = Math.min(v, d[i + 1] + 1); if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x < w - 1) v = Math.min(v, d[i + w + 1] + D); if (x) v = Math.min(v, d[i + w - 1] + D); } d[i] = v; }
  return d;
}
function escala(s, sw, sh, w, h, sx = sw, sy = sh) { // bilineal; sx, sy: parte útil de la fuente
  const o = new Float32Array(w * h); for (let y = 0; y < h; y++) { const fy = Math.max(0, Math.min(sh - 1.001, (y + .5) * sy / h - .5)), y0 = fy | 0, ty = fy - y0; for (let x = 0; x < w; x++) { const fx = Math.max(0, Math.min(sw - 1.001, (x + .5) * sx / w - .5)), x0 = fx | 0, tx = fx - x0, k = y0 * sw + x0; o[y * w + x] = (s[k] * (1 - tx) + s[k + 1] * tx) * (1 - ty) + (s[k + sw] * (1 - tx) + s[k + sw + 1] * tx) * ty; } } return o;
}
const cruce = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { if (a[k] && b[k]) i++; if (a[k] || b[k]) u++; } return i / Math.max(1, u); };

/* ---------- 1. ubicar ---------- */
function nota(b, w, h, iou, est, q, qs) { // qué tan probable es que esta pieza sea EL objeto de la foto
  const s = solido(b, w, h); if (!s || s.a < 30) return null; const f = s.f, g = forma(f, w, h); let e = 0, cx = 0, cy = 0, iq = 0;
  for (let x = 0; x < w; x++) e += f[x] + f[(h - 1) * w + x]; for (let y = 0; y < h; y++) e += f[y * w] + f[y * w + w - 1];
  for (let i = 0; i < f.length; i++) if (f[i]) { cx += i % w; cy += i / w | 0; iq += q[i]; }
  // Pesos calibrados con 122 montajes de cámaras reales sobre fondos difíciles.
  const cen = Math.hypot(cx / s.a / w - .5, (cy / s.a / h - .5) * h / w), borde = Math.min(2, e / (2 * Math.sqrt(s.a))), sol = s.a / g.env;
  let bruto = 0; for (const v of b) bruto += v;
  const rec = s.a / g.rec, lleno = bruto * s.frag / s.a;
  const n = 2.43 * iou - .03 * est + 3.51 * Math.min(.95, sol) + 17.53 * Math.min(.85, rec) + 6.79 * Math.sqrt(s.a / f.length) - 11.08 * borde + 9.83 * iq / s.a + 1.78 * iq / qs - .64 * s.frag - 3 * cen;
  return { m: f, n, a: s.a, iou, est, sol, rec, borde, frag: s.frag, lleno };
}
const dentro = (x, y) => { let i = 0; for (let k = 0; k < x.m.length; k++) if (x.m[k] && y.m[k]) i++; return i > .95 * x.a; };
// Si lo escogido es solo una parte (el lente, la moto sin rueda), sube a la versión completa del mismo objeto.
function completar(A, L, q) {
  for (let v = 0; v < 4; v++) {
    let B = null;
    for (const c of L) {
      if (c === A || c.a <= 1.04 * A.a || !dentro(A, c)) continue; const lejos = c.borde <= Math.max(.05, A.borde + .05);
      let sq = 0, n = 0; if (q) for (let i = 0; i < q.length; i++) if (c.m[i] && !A.m[i]) { sq += q[i]; n++; }
      const resalta = (lejos || c.borde < .3) && n && sq / n > .85 && c.a < 2.6 * A.a && c.sol > A.sol - .09 && c.frag > .75, nitida = lejos && c.a < 8 * A.a && c.iou > .95 && c.est > .95 && c.sol > .95 && c.rec > .8 && c.lleno > .95;
      if ((resalta || nitida) && (!B || c.n > B.n)) B = c;
    }
    if (!B) break; A = B;
  }
  return A;
}
async function ubicar({ id, a, n, b, c, w, h, key, fino }) {
  say('step', { m: 'Buscando el objeto…' });
  const gw = Math.ceil(w / 4), gh = Math.ceil(h / 4), q5 = escala(await isnet(b, 512), 512, 512, gw, gh), q0 = fino ? escala(await isnet(a, n), n, n, gw, gh) : q5, q = q0.map((v, i) => Math.max(v, q5[i])); let qs = 1e-3; for (const v of q) qs += v;
  emb = await mirada(c, w, h); who = key;
  const [nx, ny] = (fino ? [6, 8] : [5, 6]).sort((x, y) => w > h ? y - x : x - y), P = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) P.push([(i + .5) * w / nx, (j + .5) * h / ny]);
  for (const s of [q0, q5]) { const t = s.map(v => v > .4 ? 1 : 0), { l, A, n: k } = partes(t, gw, gh), D = dist(t, gw, gh); for (const j of Array.from({ length: k }, (_, i) => i + 1).sort((x, y) => A[y] - A[x]).slice(0, 2)) { let m = 0; for (let i = 0; i < l.length; i++) if (l[i] === j && (!m || D[i] > D[m])) m = i; P.push([(m % gw + .5) * 4, ((m / gw | 0) + .5) * 4]); } }
  let C = [];
  for (let z = 0; z < P.length; z++) {
    const r = await piezas(emb, [P[z]]); if (z % 6 === 0) say('step', { m: 'Buscando el objeto… ' + Math.round(z / P.length * 100) + ' %' });
    for (let j = 0; j < 4; j++) { const m = new Uint8Array(gw * gh); let s = 0, u = 0, v = 0; for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const t = r.y[j * 65536 + y * 256 + x]; if (t > 0) { m[y * gw + x] = 1; s++; } if (t > 1) u++; if (t > -1) v++; } if (s > .01 * m.length && s < .9 * m.length) C.push({ m, iou: r.iou[j], est: u / Math.max(1, v) }); }
  }
  C.sort((x, y) => y.iou + y.est - x.iou - x.est); const K = []; for (const c of C) if (K.every(k => cruce(c.m, k.m) < .88)) K.push(c);
  let L = K.map(c => nota(c.m, gw, gh, c.iou, c.est, q, qs)).filter(Boolean); for (const x of L) if (L.some(y => y !== x && y.iou > .93 && y.est > .93 && y.sol > .85 && y.borde < .05 && y.lleno > .93 && y.frag > .95 && y.a > 1.08 * x.a && dentro(x, y))) x.n -= .96; // es solo una parte de algo completo
  L.sort((x, y) => y.n - x.n); const O = L.length ? [completar(L[0], L, q)] : []; for (const c of L) if (O.length < 6 && O.every(k => cruce(c.m, k.m) < .8)) O.push(c);
  if (!O.length) { const t = q.map(v => v > .3 ? 1 : 0), s = solido(t, gw, gh); if (!s) throw new Error('no-objeto'); O.push({ m: s.f, n: 0 }); }
  const rival = O.slice(1).find(c => !dentro(c, O[0]) && !dentro(O[0], c));
  postMessage({ t: 'ok', id, gw, gh, L: O, gap: rival ? O[0].n - rival.n : 9, gpu: onGPU });
}

/* ---------- 2. afinar ---------- */
async function afinar({ id, a, n, c, w, h, cc, gw, gh, box, mw, mh, lim }) {
  say('step', { m: 'Afinando el borde de cerca…' });
  const sig = v => 1 / (1 + Math.exp(-v)), C = escala(Float32Array.from(cc), gw, gh, mw, mh), cb = C.map(v => v > .5 ? 1 : 0), Dc = dist(cb, mw, mh), N = mw * mh; let top = 0; for (let i = 0; i < N; i++) if (Dc[i] > Dc[top]) top = i;
  const r = await piezas(await mirada(c, w, h), [[(top % mw + .5) * w / mw, ((top / mw | 0) + .5) * h / mh]], [box[0] * w, box[1] * h, box[2] * w, box[3] * h]);
  let S = C, best = -1; for (let j = 0; j < 4; j++) { const z = escala(r.y.subarray(j * 65536, (j + 1) * 65536), 256, 256, mw, mh, w / 4, h / 4).map(sig), i = cruce(z.map(v => v > .5 ? 1 : 0), cb); if (i > .8 && i + .3 * r.iou[j] > best) { best = i + .3 * r.iou[j]; S = z; } }
  const q = escala(await isnet(a, n), n, n, mw, mh), lado = Math.max((box[2] - box[0]) * mw, (box[3] - box[1]) * mh), d = Math.max(3, .012 * lado);
  let sb = S.map(v => v > .5 ? 1 : 0), s = solido(sb, mw, mh); if (!s) throw new Error('no-objeto'); let f = s.f;
  { // huecos de verdad (asas, correas): solo si los dos modelos coinciden
    const { l } = partes(sb, mw, mh), H = partes(f.map((v, i) => v && !sb[i] ? 1 : 0), mw, mh), su = new Float32Array(H.n + 1); for (let i = 0; i < N; i++) su[H.l[i]] += q[i]; for (let i = 0; i < N; i++) { const k = H.l[i]; if (k && H.A[k] > .004 * s.a && su[k] / H.A[k] < .15) f[i] = 0; } }
  const qb = solido(q.map(v => v > .5 ? 1 : 0), mw, mh);
  if (qb) { const i = cruce(qb.f, f), F = (f, a) => { const g = forma(f, mw, mh); return a / g.env + a / g.rec; }; if (i > .8 && i < .95 && F(qb.f, qb.a) > F(f, s.a) + .03) f = qb.f; }
  const din = dist(f, mw, mh), dout = dist(f.map(v => v ? 0 : 1), mw, mh), cerca = new Uint8Array(N); for (let i = 0; i < N; i++) cerca[i] = q[i] > .5 && (f[i] || dout[i] <= d * 2.2) ? 1 : 0;
  const ac = cruce(cerca, f), o = new Uint8Array(N), nit = v => Math.max(0, Math.min(1, (v - .22) / .56));
  for (let i = 0; i < N; i++) { let v = din[i] > d ? 1 : f[i] || dout[i] <= d * 2.2 ? ac > .93 ? nit(q[i]) : f[i] || dout[i] <= 2 ? S[i] : 0 : 0; o[i] = v * 255 + .5; }
  if (lim) for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if (x / mw < lim[0] || x / mw > lim[2] || y / mh < lim[1] || y / mh > lim[3]) o[y * mw + x] = 0;
  const P = partes(o.map(v => v > 60 ? 1 : 0), mw, mh); let j = 1; for (let i = 1; i <= P.n; i++) if (P.A[i] > P.A[j]) j = i; // nada de manchitas sueltas
  const near = dist(P.l.map(v => v === j ? 0 : 1), mw, mh); for (let i = 0; i < N; i++) if (near[i] > 2.5) o[i] = 0;
  postMessage({ t: 'ok', id, m: o.buffer, ac, gpu: onGPU }, [o.buffer]);
}

/* ---------- 3. toque y marco ---------- */
async function mirar({ id, rgba, w, h, key }) { if (who !== key || !emb) { say('step', { m: 'Mirando la foto…' }); emb = await mirada(rgba, w, h); who = key; } postMessage({ t: 'ok', id }); }
async function toque({ id, pts, box, key }) {
  if (!emb || who !== key) return postMessage({ t: 'ok', id, miss: true });
  const r = await piezas(emb, pts, box), u = new Uint8Array(r.y.length); for (let i = 0; i < u.length; i++) u[i] = 255 / (1 + Math.exp(-r.y[i])) + .5;
  postMessage({ t: 'ok', id, m: u.buffer, iou: r.iou }, [u.buffer]);
}

async function elegir({ id, pts, box, key, w, h }) { // el objeto completo que la persona tocó o encerró
  if (!emb || who !== key) throw new Error('perdido');
  const gw = Math.ceil(w / 4), gh = Math.ceil(h / 4), r = await piezas(emb, pts, box), cero = new Float32Array(gw * gh), L = [], bw = box && (box[2] - box[0]) * (box[3] - box[1]) / 16;
  for (let j = 0; j < 4; j++) {
    const m = new Uint8Array(gw * gh); let u = 0, v = 0, en = 0, s = 0; for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const t = r.y[j * 65536 + y * 256 + x]; if (t > 0) { m[y * gw + x] = 1; s++; if (box && x * 4 >= box[0] - 8 && x * 4 <= box[2] + 8 && y * 4 >= box[1] - 8 && y * 4 <= box[3] + 8) en++; } if (t > 1) u++; if (t > -1) v++; }
    if (s < 20 || box && en / s < .5) continue; const c = nota(m, gw, gh, r.iou[j], u / Math.max(1, v), cero, 1); if (c) { if (box) c.n += 14 * en / s + 12 * Math.min(1, en / bw); if (L.every(k => cruce(k.m, c.m) < .9)) L.push(c); }
  }
  postMessage({ t: 'ok', id, gw, gh, L: L.sort((a, b) => b.n - a.n) });
}
let fila = Promise.resolve(); const OPS = { ubicar, afinar, mirar, toque, elegir };
onmessage = ({ data }) => { if (data.asset) return; fila = fila.then(async () => { try { await cargar(data.gpu); await OPS[data.op](data); } catch (e) { say('fail', { id: data.id, gpu: onGPU || !!data.gpu && !ses, m: String(e && e.message || e) }); } }); };
