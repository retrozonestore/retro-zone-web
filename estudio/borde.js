// Trabajador de píxeles: lleva la máscara al tamaño real de la foto siguiendo sus bordes
// (filtro guiado por color) y limpia el color del fondo viejo solo en el borde.
function box(s, w, h, r) {
  const t = new Float32Array(w * h), d = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let a = 0, o = y * w; for (let x = -r; x < w; x++) { if (x + r < w) a += s[o + x + r]; if (x - r - 1 >= 0) a -= s[o + x - r - 1]; if (x >= 0) t[o + x] = a / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1); } }
  const c = new Float64Array(w);
  for (let y = -r; y < h; y++) {
    if (y + r < h) for (let x = 0, o = (y + r) * w; x < w; x++) c[x] += t[o + x];
    if (y - r - 1 >= 0) for (let x = 0, o = (y - r - 1) * w; x < w; x++) c[x] -= t[o + x];
    if (y >= 0) { const n = Math.min(h - 1, y + r) - Math.max(0, y - r) + 1; for (let x = 0, o = y * w; x < w; x++) d[o + x] = c[x] / n; }
  }
  return d;
}
// Filtro guiado por color: la máscara sigue los bordes de la foto.
function guia(I, p, w, h, r, e) {
  const N = w * h;
  const mul = (a, b) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = a[i] * b[i]; return box(o, w, h, r); };
  const mI = I.map(a => box(a, w, h, r)), mp = box(p, w, h, r), Ip = I.map(a => mul(a, p));
  const V = { rr: mul(I[0], I[0]), rg: mul(I[0], I[1]), rb: mul(I[0], I[2]), gg: mul(I[1], I[1]), gb: mul(I[1], I[2]), bb: mul(I[2], I[2]) };
  const A = [0, 1, 2, 3].map(() => new Float32Array(N));
  for (let i = 0; i < N; i++) {
    const R = mI[0][i], G = mI[1][i], B = mI[2][i], P = mp[i];
    if (P < .002 || P > .998) { A[3][i] = P; continue; }
    const a = V.rr[i] - R * R + e, b = V.rg[i] - R * G, c = V.rb[i] - R * B, d = V.gg[i] - G * G + e, f = V.gb[i] - G * B, g = V.bb[i] - B * B + e;
    const x = Ip[0][i] - R * P, y = Ip[1][i] - G * P, z = Ip[2][i] - B * P;
    const i0 = d * g - f * f, i1 = c * f - b * g, i2 = b * f - c * d, det = a * i0 + b * i1 + c * i2;
    const ar = (i0 * x + i1 * y + i2 * z) / det, ag = (i1 * x + (a * g - c * c) * y + (b * c - a * f) * z) / det, ab = (i2 * x + (b * c - a * f) * y + (a * d - b * b) * z) / det;
    A[0][i] = ar; A[1][i] = ag; A[2][i] = ab; A[3][i] = P - ar * R - ag * G - ab * B;
  }
  return A;
}
// Color limpio del objeto, promediado desde el interior sólido.
function limpio(I, w1, w, h, R2) {
  const N = w * h, F = [], ww = box(w1, w, h, R2);
  for (const a of I) { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = a[i] * w1[i]; const b = box(o, w, h, R2); for (let i = 0; i < N; i++) b[i] = ww[i] > .004 ? b[i] / ww[i] : -1; F.push(b); }
  return F;
}
function coef(low, w, h, m, n) {
  const N = w * h, I = [0, 1, 2].map(() => new Float32Array(N)), p = new Float32Array(N);
  for (let y = 0; y < h; y++) {
    const fy = Math.max(0, Math.min(n - 1.001, (y + .5) * n / h - .5)), y0 = fy | 0, ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, fx = Math.max(0, Math.min(n - 1.001, (x + .5) * n / w - .5)), x0 = fx | 0, tx = fx - x0, k = y0 * n + x0;
      const v = ((m[k] * (1 - tx) + m[k + 1] * tx) * (1 - ty) + (m[k + n] * (1 - tx) + m[k + n + 1] * tx) * ty) / 255;
      p[i] = Math.max(0, Math.min(1, (v - .06) / .8));
      I[0][i] = low[i * 4] / 255; I[1][i] = low[i * 4 + 1] / 255; I[2][i] = low[i * 4 + 2] / 255;
    }
  }
  const r = Math.max(2, Math.round(Math.max(w, h) / 340)), A = guia(I, p, w, h, r, 4e-4), w1 = new Float32Array(N);
  for (let i = 0; i < N; i++) w1[i] = p[i] > .97 ? 1 : p[i] > .9 ? .05 : 1e-6;
  const F = limpio(I, w1, w, h, r * 2 + 1);
  return { A: A.map(a => box(a, w, h, r)), F, w, h };
}
function recorte({ id, full, W, H, low, w, h, m, n }) {
  const px = new Uint8ClampedArray(full), C = coef(new Uint8ClampedArray(low), w, h, new Uint8Array(m), n);
  const [a, b, c, d] = C.A, [fr, fg, fb] = C.F, L = 1 / 255;
  for (let y = 0; y < H; y++) {
    const gy = Math.max(0, Math.min(h - 1.001, (y + .5) * h / H - .5)), y0 = gy | 0, ty = gy - y0;
    for (let x = 0; x < W; x++) {
      const gx = Math.max(0, Math.min(w - 1.001, (x + .5) * w / W - .5)), x0 = gx | 0, tx = gx - x0, k = y0 * w + x0, i = (y * W + x) * 4;
      const q0 = (1 - tx) * (1 - ty), q1 = tx * (1 - ty), q2 = (1 - tx) * ty, q3 = tx * ty, S = s => s[k] * q0 + s[k + 1] * q1 + s[k + w] * q2 + s[k + w + 1] * q3;
      let v = (S(a) * px[i] + S(b) * px[i + 1] + S(c) * px[i + 2]) * L + S(d);
      v = (v - .08) / .84; v = v < 0 ? 0 : v > 1 ? 1 : v;
      if (v > 0 && v < .97 && fr[k] >= 0) {
        const t = Math.min(1, (1 - v) * 1.4);
        px[i] += (fr[k] * 255 - px[i]) * t; px[i + 1] += (fg[k] * 255 - px[i + 1]) * t; px[i + 2] += (fb[k] * 255 - px[i + 2]) * t;
      }
      px[i + 3] = v * 255 + .5;
    }
  }
  postMessage({ id, px: px.buffer }, [px.buffer]);
}

// Quita o recupera una pieza que la IA encontró con un toque, ajustándola a los bordes reales de la foto.
function zona({ id, full, cur, W, H, low, w, h, m, gw, gh, quitar }) {
  const N = w * h, L = new Uint8ClampedArray(low), I = [0, 1, 2].map(() => new Float32Array(N)), p = new Float32Array(N), M = new Uint8Array(m), O = new Uint8ClampedArray(full), C = new Uint8ClampedArray(cur);
  const lim = (v, a) => Math.max(0, Math.min(a - 1.001, v));
  for (let y = 0; y < h; y++) {
    const fy = lim((y + .5) * gh / h - .5, gh), y0 = fy | 0, ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, fx = lim((x + .5) * gw / w - .5, gw), x0 = fx | 0, tx = fx - x0, k = y0 * gw + x0;
      const v = ((M[k] * (1 - tx) + M[k + 1] * tx) * (1 - ty) + (M[k + gw] * (1 - tx) + M[k + gw + 1] * tx) * ty) / 255;
      p[i] = Math.max(0, Math.min(1, (v - .2) / .6)); for (let c = 0; c < 3; c++) I[c][i] = L[i * 4 + c] / 255;
    }
  }
  const r = Math.max(3, Math.round(Math.max(w, h) / 200)), A = guia(I, p, w, h, r, 2e-4), near = box(p, w, h, r);
  const k1 = new Float32Array(N); // lo que queda sólido después del cambio, para limpiar el color del borde
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const a = C[(Math.min(H - 1, (y + .5) * H / h | 0) * W + Math.min(W - 1, (x + .5) * W / w | 0)) * 4 + 3] / 255, v = quitar ? a - p[i] : a + p[i]; k1[i] = v > .97 ? 1 : 1e-6; }
  // Hilitos: lo que quedaría entre la pieza quitada y el borde viejo del objeto, sin tocar el resto.
  let hilo = null;
  if (quitar) {
    const D = Math.max(3, Math.round(Math.max(w, h) * .013)), a1 = new Float32Array(N), afu = new Float32Array(N), zo = new Float32Array(N), nuc = new Float32Array(N); hilo = new Float32Array(N);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { a1[i] = C[(Math.min(H - 1, (y + .5) * H / h | 0) * W + Math.min(W - 1, (x + .5) * W / w | 0)) * 4 + 3] / 255; afu[i] = a1[i] < .5 ? 1 : 0; zo[i] = p[i] > .5 ? 1 : 0; }
    const dz = box(zo, w, h, D), df = box(afu, w, h, D);
    for (let i = 0; i < N; i++) nuc[i] = a1[i] > .5 && !zo[i] && !(dz[i] > 0 && df[i] > 0) ? 1 : 0;
    const dn = box(nuc, w, h, D + 1);
    for (let i = 0; i < N; i++) if (dz[i] > 1e-6 && nuc[i] === 0 && dn[i] < 1e-6 && (df[i] > 1e-6 || zo[i])) { hilo[i] = 1; k1[i] = 1e-6; }
  }
  const F = limpio(I, k1, w, h, r + 2), [a, b, c, d] = A.map(z => box(z, w, h, r)), [fr, fg, fb] = F;
  for (let y = 0; y < H; y++) {
    const gy = lim((y + .5) * h / H - .5, h), y0 = gy | 0, ty = gy - y0;
    for (let x = 0; x < W; x++) {
      const gx = lim((x + .5) * w / W - .5, w), x0 = gx | 0, tx = gx - x0, k = y0 * w + x0, i = (y * W + x) * 4;
      const hl = hilo && (hilo[k] || hilo[k + 1] || hilo[k + w] || hilo[k + w + 1]);
      if (near[k] < .002 && near[k + w + 1] < .002 && !hl) continue;
      const q0 = (1 - tx) * (1 - ty), q1 = tx * (1 - ty), q2 = (1 - tx) * ty, q3 = tx * ty, S = s => s[k] * q0 + s[k + 1] * q1 + s[k + w] * q2 + s[k + w + 1] * q3;
      let R = (S(a) * O[i] + S(b) * O[i + 1] + S(c) * O[i + 2]) / 255 + S(d); R = (R - .25) / .5; R = R < 0 ? 0 : R > 1 ? 1 : R;
      const a0 = C[i + 3] / 255; let v = quitar ? a0 - R : a0 + R;
      if (quitar && a0 < .92 && S(near) > .12) v = 0; // no dejar un hilito del borde viejo
      if (hl) v = Math.min(v, 1 - Math.min(1, 1.5 * (hilo[k] * (1 - tx) * (1 - ty) + hilo[k + 1] * tx * (1 - ty) + hilo[k + w] * (1 - tx) * ty + hilo[k + w + 1] * tx * ty)));
      v = v < 0 ? 0 : v > 1 ? 1 : v; if (Math.abs(v - a0) < .004) continue;
      let cr = quitar ? C[i] : O[i], cg = quitar ? C[i + 1] : O[i + 1], cb = quitar ? C[i + 2] : O[i + 2];
      if (v < .97 && fr[k] >= 0) { const t = Math.min(1, (1 - v) * 1.4); cr += (fr[k] * 255 - cr) * t; cg += (fg[k] * 255 - cg) * t; cb += (fb[k] * 255 - cb) * t; }
      C[i] = cr; C[i + 1] = cg; C[i + 2] = cb; C[i + 3] = v * 255 + .5;
    }
  }
  postMessage({ id, px: C.buffer }, [C.buffer]);
}
onmessage = ({ data }) => (data.op === 'zona' ? zona : recorte)(data);
