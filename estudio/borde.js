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
  const r = Math.max(2, Math.round(Math.max(w, h) / 340)), e = 4e-4;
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
  // Color limpio del objeto, promediado desde el interior sólido.
  const F = [], w1 = new Float32Array(N);
  for (let i = 0; i < N; i++) w1[i] = p[i] > .97 ? 1 : p[i] > .9 ? .05 : 1e-6;
  const R2 = r * 2 + 1, ww = box(w1, w, h, R2);
  for (const a of I) { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = a[i] * w1[i]; const b = box(o, w, h, R2); for (let i = 0; i < N; i++) b[i] = ww[i] > .004 ? b[i] / ww[i] : -1; F.push(b); }
  return { A: A.map(a => box(a, w, h, r)), F, w, h };
}
onmessage = ({ data: { id, full, W, H, low, w, h, m, n } }) => {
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
};
