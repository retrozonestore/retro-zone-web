// Color: ajustes, curvas, ruedas, HSL, filtros y LUT. Todo se hornea en una sola tabla 3D por clip,
// así el video se pinta igual de rápido con un ajuste que con veinte.
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, L = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], step = (a, b, v) => { const x = cl((v - a) / (b - a)); return x * x * (3 - 2 * x); };
const S = (c, s) => { const l = L(c); return [mix(l, c[0], s), mix(l, c[1], s), mix(l, c[2], s)]; };
const C = (c, a) => c.map(v => { const x = cl(v), s = x * x * (3 - 2 * x); return a >= 0 ? x + (s - x) * a * 1.9 : .5 + (x - .5) * (1 + a * .7); });
const G = (c, r, g, b) => [c[0] * r, c[1] * g, c[2] * b], P = (c, e) => c.map(v => Math.max(0, v) ** e), F = (c, a) => c.map(v => a + v * (1 - a * 1.35));
/** Tiñe sombras y luces por separado. */
const T = (c, s, h) => { const l = cl(L(c)), a = (1 - l) ** 1.6, b = l ** 1.3; return c.map((v, i) => v + s[i] * a + h[i] * b); };
const M = (c, r = .32, g = .56, b = .12) => { const l = c[0] * r + c[1] * g + c[2] * b; return [l, l, l]; };

/** clave: [nombre, grupo, función]. Las primeras diez son las de siempre: los proyectos viejos se ven igual. */
export const LOOKS = {
  original: ['Original', '', null],
  cine: ['Cine', 'Cine', c => { const l = cl(L(c)), d = 1 - l; return S(C([c[0] + .055 * l - .03 * d, c[1] + .012 * l + .004 * d, c[2] - .05 * l + .045 * d], .22), .92); }],
  lujo: ['Lujo', 'Cine', c => { const l = cl(L(c)); return C(P(S([c[0] + .04 * l, c[1] + .012 * l, c[2] - .045 * l], .68), 1.16), .26); }],
  noche: ['Noche azul', 'Cine', c => C(S(T(c, [-.03, 0, .07], [-.02, .01, .03]), .82), .24)],
  desierto: ['Desierto', 'Cine', c => C(S(T(G(c, 1.06, 1, .86), [.02, -.005, -.02], [.05, .02, -.05]), .88), .16)],
  esmeralda: ['Esmeralda', 'Cine', c => C(S(T(c, [-.04, .02, .015], [.02, .02, -.03]), .84), .2)],
  suspenso: ['Suspenso', 'Cine', c => C(P(S(T(c, [-.02, .015, .02], [-.02, .02, 0]), .55), 1.1), .32)],
  dorada: ['Hora dorada', 'Cine', c => S(T(G(c, 1.08, 1.01, .84), [.02, 0, .01], [.06, .025, -.04]), 1.08)],
  vintage: ['Vintage', 'Retro', c => G(F(S(c, .72), .07), 1.05, .99, .86).map((v, i) => v + [.012, 0, .02][i])],
  digital: ['Digicam 2000', 'Retro', c => S(C(P(G(c, 1.03, 1.015, 1.04).map(v => 1 - cl(v)), 1.18).map(v => 1 - v), .3), 1.14)],
  digicamfria: ['Digicam fría', 'Retro', c => S(C(T(G(c, .95, 1.01, 1.09), [0, 0, .03], [-.01, .01, .02]), .26), 1.1)],
  digicamrosa: ['Digicam rosa', 'Retro', c => S(C(T(G(c, 1.05, .97, 1.04), [.02, 0, .03], [.02, -.01, .01]), .2), 1.08)],
  carrete: ['Carrete 200', 'Retro', c => F(C(T(G(c, 1.04, 1, .93), [0, .01, .02], [.03, .02, -.03]), .14), .035)],
  diapositiva: ['Diapositiva', 'Retro', c => S(C(T(c, [.01, -.01, .02], [.02, .01, -.02]), .3), 1.28)],
  polaroid: ['Instantánea', 'Retro', c => F(S(C(T(G(c, 1.05, 1.02, .95), [.02, .02, .05], [.02, .02, -.02]), -.06), .86), .08)],
  super8: ['Super 8', 'Retro', c => F(C(S(G(c, 1.12, 1, .78), .8), .22), .05)],
  setentas: ['Años 70', 'Retro', c => F(S(T(G(c, 1.08, .99, .8), [.05, .01, -.02], [.03, .02, -.05]), .78), .05)],
  vhs: ['Cinta', 'Retro', c => F(S(T(c, [.02, 0, .05], [.01, .01, .01]), .85), .06)],
  mate: ['Mate', 'Suave', c => S(c, .86).map(v => .075 + v * .86)],
  crema: ['Crema', 'Suave', c => F(S(T(G(c, 1.03, 1.01, .94), [.02, .012, 0], [.025, .015, -.01]), .82), .05)],
  porcelana: ['Porcelana', 'Suave', c => S(P(c, .86).map((v, i) => v * [1.01, 1, 1.02][i]), .88)],
  durazno: ['Durazno', 'Suave', c => S(T(P(c, .92), [.03, .005, .01], [.03, .005, -.02]), .95)],
  lavanda: ['Lavanda', 'Suave', c => F(S(T(c, [.02, 0, .05], [.015, 0, .03]), .85), .045)],
  nube: ['Nube', 'Suave', c => F(S(P(G(c, .98, 1, 1.03), .9), .74), .06)],
  calido: ['Cálido', 'Vivo', c => S(G(c, 1.08, 1.01, .87), 1.06)],
  frio: ['Frío', 'Vivo', c => S(G(c, .91, 1, 1.09), .96)],
  vibrante: ['Vibrante', 'Vivo', c => C(S(c, 1.38), .1)],
  playa: ['Playa', 'Vivo', c => S(T(P(c, .93), [-.02, .02, .04], [.04, .02, -.02]), 1.18)],
  comida: ['Comida', 'Vivo', c => C(S(G(P(c, .92), 1.06, 1.01, .92), 1.24), .08)],
  joya: ['Joya', 'Vivo', c => C(S(T(P(c, .95), [0, 0, .015], [.03, .018, -.02]), 1.1), .24)],
  neon: ['Neón', 'Vivo', c => S(C(T(c, [.04, -.03, .1], [.02, -.01, .04]), .3), 1.35)],
  bosque: ['Bosque', 'Vivo', c => S(T(G(c, .98, 1.04, .94), [-.02, .02, 0], [.02, .02, -.03]), 1.06)],
  mono: ['Blanco y negro', 'B y N', c => C(M(c), .18)],
  monofuerte: ['Contraste', 'B y N', c => C(C(M(c, .4, .5, .1), .45), .2)],
  monosuave: ['Plata', 'B y N', c => F(M(P(c, .9)), .08)],
  sepia: ['Sepia', 'B y N', c => { const m = C(M(c), .08); return [m[0] * 1.07 + .02, m[1] * .95 + .01, m[2] * .76]; }],
  selenio: ['Tinta', 'B y N', c => T(C(M(c), .2), [.02, 0, .06], [.01, 0, .01])],
};
export const FILTERS = Object.fromEntries(Object.entries(LOOKS).map(([k, v]) => [k, v[0]]));

export const ADJUST = [['exp', 'Exposición'], ['bri', 'Brillo'], ['con', 'Contraste'], ['hi', 'Luces'], ['sh', 'Sombras'], ['wh', 'Blancos'], ['bl', 'Negros'], ['temp', 'Temperatura'], ['tint', 'Tinte'], ['sat', 'Saturación'], ['vib', 'Intensidad'], ['fade', 'Desvanecido', 0], ['sharp', 'Nitidez', 0], ['clar', 'Claridad'], ['vig', 'Viñeta', 0], ['grain', 'Grano', 0]];
export const BANDS = [['Rojo', 0, '#e2575c'], ['Naranja', 30, '#e8954a'], ['Amarillo', 60, '#e3cf52'], ['Verde', 120, '#5fb56a'], ['Aguamarina', 180, '#54bdb9'], ['Azul', 225, '#5b83dd'], ['Morado', 270, '#9a6bd8'], ['Magenta', 315, '#d862b4']];

/** Curva suave que nunca se devuelve, a partir de los puntos que mueve la persona. */
export function curve(points, n = 256) {
  const p = [...points].sort((a, b) => a[0] - b[0]), out = new Float32Array(n), m = [], d = [];
  for (let i = 0; i < p.length - 1; i++) d.push((p[i + 1][1] - p[i][1]) / Math.max(1e-4, p[i + 1][0] - p[i][0]));
  for (let i = 0; i < p.length; i++) m.push(!i ? d[0] : i === p.length - 1 ? d[i - 1] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  for (let q = 0, i = 0; q < n; q++) {
    const x = q / (n - 1); if (x <= p[0][0]) { out[q] = p[0][1]; continue; } if (x >= p.at(-1)[0]) { out[q] = p.at(-1)[1]; continue; }
    while (x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, a = t * t, b = a * t;
    out[q] = cl((2 * b - 3 * a + 1) * p[i][1] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * p[i + 1][1] + (b - a) * h * m[i + 1]);
  }
  return out;
}
const at = (t, v) => { const x = cl(v) * (t.length - 1), i = x | 0; return i + 1 < t.length ? mix(t[i], t[i + 1], x - i) : t[i]; };
const hue = (x, y) => { const a = Math.atan2(y, x), r = Math.min(1, Math.hypot(x, y)); return [0, 1, 2].map(i => Math.cos(a - i * 2 * Math.PI / 3) * r); };
const toHsl = ([r, g, b]) => { const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; if (d < 1e-5) return [0, 0, l]; return [(M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60, d / Math.max(1e-5, 1 - Math.abs(2 * l - 1)), l]; };
const fromHsl = ([h, s, l]) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = h / 60, f = n => { const k = (n + x * 2) % 12; return l - c / 2 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; };

/** ¿Hay algo que cambiar? Si no, no se usa tabla. */
const some = o => o && Object.values(o).some(v => Array.isArray(v) ? v.some(Boolean) : v && typeof v === 'object' ? Object.values(v).some(Boolean) : v), LUTKEYS = ['exp', 'bri', 'con', 'hi', 'sh', 'wh', 'bl', 'temp', 'tint', 'sat', 'vib', 'fade'];
export const colored = g => !!g && (LUTKEYS.some(k => g.adj?.[k]) || g.filter && g.filter !== 'original' || !!g.curves || some(g.wheels) || some(g.hsl) || !!g.lut);
export const colorKey = g => JSON.stringify([LUTKEYS.map(k => g.adj?.[k] || 0), g.filter, g.fmix, g.curves, g.wheels, g.hsl, g.lut, g.lmix]);

/** Función de color completa para una combinación de ajustes. */
export function grade(g, luts) {
  const a = g.adj || {}, look = LOOKS[g.filter]?.[2], fm = g.fmix ?? 1, lut = g.lut && luts?.get(g.lut), lm = g.lmix ?? 1, cv = g.curves && Object.fromEntries(Object.entries(g.curves).map(([k, p]) => [k, curve(p)])), w = some(g.wheels) && ['s', 'm', 'h'].map(k => { const v = g.wheels[k] || [0, 0, 0]; return hue(v[0], v[1]).map(q => q + v[2]); }), hsl = some(g.hsl) && g.hsl;
  return (r, gr, b) => {
    let c = [r, gr, b];
    if (a.exp) { const e = 2 ** (a.exp * 1.6); c = c.map(v => 1 - (1 - Math.min(v, 1)) ** e); }
    if (a.temp || a.tint) c = G(c, 1 + .22 * (a.temp || 0) + .06 * (a.tint || 0), 1 - .14 * (a.tint || 0), 1 - .26 * (a.temp || 0) + .06 * (a.tint || 0));
    if (a.bri) c = c.map(v => v + a.bri * .3);
    if (a.hi || a.sh || a.wh || a.bl) { const l = cl(L(c)), k = (a.hi || 0) * .32 * step(.35, .85, l) * (1 - step(.92, 1.15, l)) + (a.sh || 0) * .32 * (1 - step(.12, .6, l)) * step(-.12, .14, l) + (a.wh || 0) * .22 * step(.55, 1, l) + (a.bl || 0) * .2 * (1 - step(0, .4, l)); c = c.map(v => v + k * (.35 + .65 * (l > .02 ? v / l : 1))); }
    c = C(c, a.con || 0);
    if (cv) { if (cv.m) c = c.map(v => at(cv.m, v)); if (cv.r) c[0] = at(cv.r, c[0]); if (cv.g) c[1] = at(cv.g, c[1]); if (cv.b) c[2] = at(cv.b, c[2]); }
    if (w) c = c.map((v, i) => { v = cl(v); v += w[0][i] * .22 * (1 - v) ** 2; v = Math.max(0, v) ** (2 ** (-w[1][i] * .9)); return v * (1 + w[2][i] * .4); });
    if (a.sat) c = S(c, 1 + a.sat);
    if (a.vib) { const M = Math.max(...c), m = Math.min(...c); c = S(c, 1 + a.vib * (1 - cl((M - m) * 1.4))); }
    if (hsl) { const q = toHsl(c.map(v => cl(v))), h = q[0]; let dh = 0, ds = 0, dl = 0; BANDS.forEach(([, k], i) => { const v = hsl[i]; if (!v) return; const p = BANDS[(i + 7) % 8][1], n = BANDS[(i + 1) % 8][1], x = ((h - k + 540) % 360) - 180, z = x < 0 ? 1 + x / ((k - p + 360) % 360) : 1 - x / ((n - k + 360) % 360); if (z > 0) { dh += v[0] * z; ds += v[1] * z; dl += v[2] * z; } }); const f = step(.02, .2, q[1]); c = fromHsl([(h + dh * 30 * f + 360) % 360, cl(q[1] * (1 + ds)), cl(q[2] + dl * .25 * f)]); }
    if (look && fm) { const q = look(c); c = c.map((v, i) => mix(cl(v), q[i], fm)); }
    if (lut && lm) { const q = sample(lut, c); c = c.map((v, i) => mix(cl(v), q[i], lm)); }
    if (a.fade) c = c.map(v => a.fade * .16 + v * (1 - a.fade * .22));
    return c;
  };
}
/** Tabla 3D lista para la tarjeta gráfica (10 bits por canal). */
export function bake(g, luts, n = 33) {
  const f = grade(g, luts), out = new Uint32Array(n ** 3), q = v => cl(v) * 1023 + .5 | 0; let i = 0;
  for (let b = 0; b < n; b++) for (let gr = 0; gr < n; gr++) for (let r = 0; r < n; r++) { const c = f(r / (n - 1), gr / (n - 1), b / (n - 1)); out[i++] = (q(c[0]) | q(c[1]) << 10 | q(c[2]) << 20 | 3 << 30) >>> 0; }
  return out;
}

// ── Archivos .cube ───────────────────────────────────────────────────────
export function parseCube(text) {
  let n3 = 0, n1 = 0, title = '', lo = [0, 0, 0], hi = [1, 1, 1]; const v = [];
  for (const raw of text.split(/\r?\n/)) {
    const s = raw.trim(); if (!s || s[0] === '#') continue;
    if (/^TITLE/i.test(s)) { title = s.replace(/^TITLE\s*/i, '').replace(/^"|"$/g, ''); continue; }
    const p = s.split(/\s+/);
    if (/^LUT_3D_SIZE/i.test(s)) n3 = +p[1]; else if (/^LUT_1D_SIZE/i.test(s)) n1 = +p[1]; else if (/^DOMAIN_MIN/i.test(s)) lo = p.slice(1, 4).map(Number); else if (/^DOMAIN_MAX/i.test(s)) hi = p.slice(1, 4).map(Number); else if (/^LUT_[13]D_INPUT_RANGE/i.test(s)) { lo = Array(3).fill(+p[1]); hi = Array(3).fill(+p[2]); }
    else if (/^[-+.\d]/.test(s)) { if (p.length < 3) continue; v.push(+p[0], +p[1], +p[2]); }
  }
  const need = n3 ? n3 ** 3 : n1; if (!need || n3 > 129 || n1 > 65536) throw new Error('Ese archivo no es un LUT .cube válido.');
  if (v.length < need * 3 || v.slice(0, need * 3).some(x => !Number.isFinite(x))) throw new Error('Ese LUT está incompleto o dañado.');
  return { title, n3, n1, lo, hi, data: new Float32Array(v.slice(0, need * 3)) };
}
function sample(t, c) {
  const x = c.map((v, i) => cl((v - t.lo[i]) / Math.max(1e-6, t.hi[i] - t.lo[i]))), d = t.data;
  if (!t.n3) return x.map((v, i) => { const p = v * (t.n1 - 1), a = p | 0, b = Math.min(a + 1, t.n1 - 1); return mix(d[a * 3 + i], d[b * 3 + i], p - a); });
  const n = t.n3, p = x.map(v => v * (n - 1)), a = p.map(v => Math.min(v | 0, n - 2)), f = p.map((v, i) => v - a[i]), at3 = (r, g, b, i) => d[((b * n + g) * n + r) * 3 + i];
  return [0, 1, 2].map(i => { const e = k => mix(mix(at3(a[0], a[1], a[2] + k, i), at3(a[0] + 1, a[1], a[2] + k, i), f[0]), mix(at3(a[0], a[1] + 1, a[2] + k, i), at3(a[0] + 1, a[1] + 1, a[2] + k, i), f[0]), f[1]); return mix(e(0), e(1), f[2]); });
}
/** Guarda el color de un clip como LUT para usarlo en Premiere, DaVinci u otro editor. */
export function toCube(g, luts, title, n = 33) {
  const f = grade(g, luts), out = [`TITLE "${title.replace(/"/g, '')}"`, `LUT_3D_SIZE ${n}`, 'DOMAIN_MIN 0.0 0.0 0.0', 'DOMAIN_MAX 1.0 1.0 1.0'];
  for (let b = 0; b < n; b++) for (let gr = 0; gr < n; gr++) for (let r = 0; r < n; r++) out.push(f(r / (n - 1), gr / (n - 1), b / (n - 1)).map(v => cl(v).toFixed(6)).join(' ')); return out.join('\n') + '\n';
}
