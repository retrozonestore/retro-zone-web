// La inteligencia de la app: analiza cuadros y audio, y arma propuestas. No toca la pantalla ni la red.
import { FILTERS } from './color.js';
import { CUTS, EFFECTS } from './fx.js';
export const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const sum = a => a.reduce((x, y) => x + y, 0);
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// ── Cuadros ──────────────────────────────────────────────────────────────
/** Resume un cuadro pequeño (unos 64 px) en RGBA. */
export function features(time, w, h, px) {
  const n = w * h, luma = new Float32Array(n), grid = new Float32Array(192), cells = new Float32Array(64), hist = new Float32Array(24);
  let s = 0, s2 = 0, sat = 0, warm = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, r = px[i * 4] / 255, g = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255;
    const l = .2126 * r + .7152 * g + .0722 * b, hi = Math.max(r, g, b), lo = Math.min(r, g, b);
    luma[i] = l; s += l; s2 += l * l; sat += hi > .02 ? (hi - lo) / hi : 0; warm += r - b;
    const c = Math.floor(y * 8 / h) * 8 + Math.floor(x * 8 / w);
    grid[c * 3] += r; grid[c * 3 + 1] += g; grid[c * 3 + 2] += b; cells[c]++;
    hist[Math.min(7, r * 8 | 0)]++; hist[8 + Math.min(7, g * 8 | 0)]++; hist[16 + Math.min(7, b * 8 | 0)]++;
  }
  for (let c = 0; c < 64; c++) if (cells[c]) for (let k = 0; k < 3; k++) grid[c * 3 + k] /= cells[c];
  let edges = 0, ex = 0, ey = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, e = Math.abs(4 * luma[i] - luma[i - 1] - luma[i + 1] - luma[i - w] - luma[i + w]);
    edges += e; ex += e * x; ey += e * y;
  }
  return { time, w, h, luma, grid, hist: hist.map(v => v / n), mean: s / n, contrast: Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)),
    sat: sat / n, warm: warm / n, sharp: edges / n, fx: edges ? ex / edges / w : .5, fy: edges ? ey / edges / h : .5 };
}
export function difference(a, b) {
  let h = 0, g = 0;
  for (let i = 0; i < 24; i++) h += Math.abs(a.hist[i] - b.hist[i]);
  for (let i = 0; i < 192; i++) g += Math.abs(a.grid[i] - b.grid[i]);
  return .5 * h / 6 + .5 * Math.min(1, g / 192 * 3);
}
function blur(s, w, h) {
  const o = Float32Array.from(s);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    o[i] = s[i] * .25 + (s[i - 1] + s[i + 1] + s[i - w] + s[i + w]) * .125 + (s[i - w - 1] + s[i - w + 1] + s[i + w - 1] + s[i + w + 1]) * .0625;
  }
  return o;
}
const det = a => a[0] * (a[4] * a[8] - a[5] * a[7]) - a[1] * (a[3] * a[8] - a[5] * a[6]) + a[2] * (a[3] * a[7] - a[4] * a[6]);
/** Movimiento de cámara entre dos cuadros; ignora lo que se mueve por su cuenta. */
export function motion(a, b) {
  const { w, h } = a, none = { x: 0, y: 0, zoom: 0 };
  if (w !== b.w || h !== b.h || w <= 8 || h <= 8 || b.time <= a.time) return none;
  const la = blur(a.luma, w, h), lb = blur(b.luma, w, h), n = (w - 4) * (h - 4);
  const gx = new Float64Array(n), gy = new Float64Array(n), gz = new Float64Array(n), gt = new Float64Array(n), k = new Float64Array(n).fill(1);
  let j = 0;
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++, j++) {
    const i = y * w + x;
    gx[j] = (la[i + 1] - la[i - 1] + lb[i + 1] - lb[i - 1]) / 4; gy[j] = (la[i + w] - la[i - w] + lb[i + w] - lb[i - w]) / 4;
    gz[j] = gx[j] * (x - w / 2) + gy[j] * (y - h / 2); gt[j] = lb[i] - la[i];
  }
  let s = [0, 0, 0];
  for (let pass = 0; pass < 4; pass++) {
    let a0 = 1e-4, a1 = 0, a2 = 0, a4 = 1e-4, a5 = 0, a8 = 1e-4, v0 = 0, v1 = 0, v2 = 0;
    for (let i = 0; i < n; i++) {
      const q = k[i], x = gx[i], y = gy[i], z = gz[i], t = gt[i];
      a0 += q * x * x; a1 += q * x * y; a2 += q * x * z; a4 += q * y * y; a5 += q * y * z; a8 += q * z * z;
      v0 -= q * x * t; v1 -= q * y * t; v2 -= q * z * t;
    }
    const m = [a0, a1, a2, a1, a4, a5, a2, a5, a8], v = [v0, v1, v2], d = det(m);
    if (Math.abs(d) < 1e-12) return none;
    s = [0, 1, 2].map(c => { const q = [...m]; for (let r = 0; r < 3; r++) q[r * 3 + c] = v[r]; return det(q) / d; });
    if (pass === 3) break;
    const res = Float64Array.from(gx, (_, i) => Math.abs(gt[i] + gx[i] * s[0] + gy[i] * s[1] + gz[i] * s[2]));
    const scale = Float64Array.from(res).sort()[n >> 1] * 1.5 + .004;
    for (let i = 0; i < n; i++) k[i] = 1 / (1 + (res[i] / scale) ** 2);
  }
  const dt = b.time - a.time;
  return { x: s[0] / w / dt, y: s[1] / w / dt, zoom: s[2] / dt };
}

// ── Cortes y transiciones ────────────────────────────────────────────────
export function findCuts(f) {
  if (f.length <= 4) return [];
  const step = (f.at(-1).time - f[0].time) / (f.length - 1), diff = [0];
  for (let i = 1; i < f.length; i++) diff.push(difference(f[i], f[i - 1]));
  const radius = Math.max(4, .6 / step | 0), high = diff.map((d, i) => {
    if (!i) return false;
    const near = [];
    for (let j = Math.max(1, i - radius); j <= Math.min(diff.length - 1, i + radius); j++) if (Math.abs(j - i) > 1) near.push(diff[j]);
    return d > Math.max(.11, (near.length ? median(near) : 0) * 3.2 + .035);
  });
  let cuts = [];
  const gap = Math.max(1, .14 / step | 0);
  for (let i = 1; i < diff.length;) {
    if (!high[i]) { i++; continue; }
    let last = i, j = i + 1;
    while (j < diff.length && j - last <= gap && (j - i) * step < .7) { if (high[j]) last = j; j++; }
    const length = (last - i + 1) * step;
    if (difference(f[i - 1], f[last]) > .09)
      cuts.push({ time: (f[i - 1].time + f[last].time) / 2, kind: length < Math.max(.14, step * 2.5) ? 'corte' : 'deslizar', dur: length });
    i = last + 1;
  }
  for (const s of [...extremes(f, step), ...blends(f, step)]) {
    const reach = Math.max(.3, s.dur / 2 + .12);
    if (cuts.some(c => !['corte', 'deslizar'].includes(c.kind) && Math.abs(c.time - s.time) < reach)) continue;
    cuts = cuts.filter(c => Math.abs(c.time - s.time) >= reach); cuts.push(s);
  }
  cuts.sort((a, b) => a.time - b.time);
  const clean = [];
  for (const c of cuts) {
    const l = clean.at(-1), d = l ? c.time - l.time : 9;
    if (d <= .12 || (d < .7 && c.kind === l.kind && c.kind !== 'corte')) continue;
    clean.push(c);
  }
  return clean;
}
function extremes(f, step) {
  const out = [], side = Math.max(1, .4 / step | 0);
  for (let i = 1; i < f.length - 1;) {
    const l = f[i].mean, bright = l > .88;
    if (!bright && l >= .07) { i++; continue; }
    let j = i;
    while (j + 1 < f.length && (bright ? f[j + 1].mean > .88 : f[j + 1].mean < .07)) j++;
    const a = f[Math.max(0, i - side)].mean, b = f[Math.min(f.length - 1, j + side)].mean, len = (j - i + 1) * step;
    if (len <= .8 && j < f.length - 1 && (bright ? Math.max(a, b) < l - .12 : Math.min(a, b) > l + .08))
      out.push({ time: (f[i].time + f[j].time) / 2, kind: bright ? 'blanco' : 'negro', dur: bright ? Math.max(.2, len) : len + .5 });
    i = j + 1;
  }
  return out;
}
function blends(f, step) {
  const R = Math.max(2, .4 / step | 0), out = [];
  if (f.length <= R * 2 + 1) return out;
  const wide = f.map(() => 0), err = f.map(() => 1);
  for (let i = R; i < f.length - R; i++) {
    const a = f[i - R], b = f[i + R], m = f[i];
    if ((wide[i] = difference(a, b)) <= .12) continue;
    let e = 0, span = 0;
    for (let k = 0; k < 192; k++) { e += Math.abs(m.grid[k] - (a.grid[k] + b.grid[k]) / 2); span += Math.abs(a.grid[k] - b.grid[k]); }
    err[i] = span ? e / span : 1;
  }
  for (let i = R; i < f.length - R; i++) {
    if (wide[i] <= .12 || err[i] >= .22) continue;
    let best = true;
    for (let j = Math.max(R, i - R); j <= Math.min(f.length - R - 1, i + R); j++) if (j !== i && err[j] <= err[i]) best = false;
    if (!best) continue;
    const before = difference(f[Math.max(0, i - R * 2)], f[i - R]), after = difference(f[i + R], f[Math.min(f.length - 1, i + R * 2)]);
    if (wide[i] > .05 + 2.2 * Math.max(before, after)) out.push({ time: f[i].time, kind: 'disolver', dur: .5 });
  }
  return out;
}

// ── Ritmo de la música ───────────────────────────────────────────────────
export function findBeats(x, rate) {
  const hop = Math.max(1, rate / 100 | 0), fps = rate / hop, env = onsets(x, rate, hop);
  if (env.length <= fps * 3) return null;
  let energy = 0; for (const v of env) energy += v * v;
  if (energy < 1e-6) return null;
  const n = env.length, corr = lag => {
    const b = Math.floor(lag), k = lag - b; if (b + 1 >= n) return 0;
    let t = 0; for (let i = 0; i < n - b - 1; i++) t += env[i] * (env[i + b] * (1 - k) + env[i + b + 1] * k);
    return t / (n - b - 1) * n;
  };
  let bpm = 120, top = -1;
  for (let b = 60; b <= 190; b += .5) {
    const lag = fps * 60 / b, s = (corr(lag) + .5 * corr(lag * 2) + .25 * corr(lag * 4)) * Math.exp(-.5 * (Math.log2(b / 118) / .75) ** 2);
    if (s > top) { top = s; bpm = b; }
  }
  const from = bpm; top = -1;
  for (let b = from - .5; b <= from + .5; b += .05) { const lag = fps * 60 / b, s = corr(lag * 4) + corr(lag * 8); if (s > top) { top = s; bpm = b; } }
  const period = fps * 60 / bpm, confidence = clamp(corr(period) / energy, 0, 1);
  const score = Float64Array.from(env), prev = new Int32Array(n).fill(-1), near = Math.max(1, period * .6 | 0), far = period * 1.6 | 0;
  for (let i = near; i < n; i++) {
    let best = 0, at = -1;
    for (let j = Math.max(0, i - far); j <= i - near; j++) { const d = Math.log((i - j) / period), v = score[j] - 6 * d * d; if (v > best) { best = v; at = j; } }
    if (at >= 0) { score[i] += best; prev[i] = at; }
  }
  let c = Math.max(0, n - (period * 1.2 | 0));
  for (let i = c; i < n; i++) if (score[i] > score[c]) c = i;
  const beats = []; for (; c >= 0; c = prev[c]) beats.push(c / fps);
  beats.reverse();
  if (beats.length > 8) bpm = 60 * (beats.length - 1) / (beats.at(-1) - beats[0]);
  return { bpm, beats, confidence };
}
function onsets(x, rate, hop) {
  const kl = 1 - Math.exp(-2 * Math.PI * 180 / rate), kh = 1 - Math.exp(-2 * Math.PI * 2500 / rate), bass = [], treble = [];
  let low = 0, mid = 0;
  for (let i = 0; i + hop <= x.length; i += hop) {
    let eb = 0, et = 0;
    for (let k = i; k < i + hop; k++) { low += kl * (x[k] - low); mid += kh * (x[k] - mid); eb += low * low; const t = x[k] - mid; et += t * t; }
    bass.push(Math.log1p(Math.sqrt(eb / hop) * 60)); treble.push(Math.log1p(Math.sqrt(et / hop) * 60));
  }
  if (bass.length <= 3) return [];
  const rise = (a, n) => Math.max(0, a[n] - (n > 1 ? Math.max(a[n - 1], a[n - 2]) : a[n - 1])), flux = [0], pre = [0];
  for (let n = 1; n < bass.length; n++) flux.push(1.4 * rise(bass, n) + rise(treble, n));
  for (const v of flux) pre.push(pre.at(-1) + v);
  const out = flux.map((v, n) => { const a = Math.max(0, n - 20), b = Math.min(flux.length, n + 21); return Math.max(0, v - (pre[b] - pre[a]) / (b - a)); });
  let top = 0; for (const v of out) top = Math.max(top, v);
  return top ? out.map(v => v / top) : out;
}
export function nearestBeat(g, t, sub = 1) {
  if (!g.beats.length) return t;
  let b = g.beats[0]; for (const v of g.beats) if (Math.abs(v - t) < Math.abs(b - t)) b = v;
  if (sub < 2) return b;
  const s = 60 / g.bpm / sub; return b + Math.round((t - b) / s) * s;
}

// ── Estilo ───────────────────────────────────────────────────────────────
const lookOf = f => ({ luma: sum(f.map(v => v.mean)) / f.length, contrast: sum(f.map(v => v.contrast)) / f.length, sat: sum(f.map(v => v.sat)) / f.length, warm: sum(f.map(v => v.warm)) / f.length });
export function studyReference(name, f, duration, beats) {
  const cuts = findCuts(f), edges = [0, ...cuts.map(c => c.time), duration], shots = [], mix = {};
  for (let i = 0; i + 1 < edges.length; i++) {
    const a = edges[i], b = edges[i + 1]; if (b - a <= .05) continue;
    const m = Math.min(.1, (b - a) * .2), inside = f.filter(v => v.time >= a + m && v.time <= b - m), mv = inside.slice(1).map((v, k) => motion(inside[k], v));
    shots.push({ dur: b - a, x: mv.length ? median(mv.map(v => v.x)) : 0, y: mv.length ? median(mv.map(v => v.y)) : 0, zoom: mv.length ? median(mv.map(v => v.zoom)) : 0 });
  }
  for (const c of cuts) mix[c.kind] = (mix[c.kind] || 0) + 1 / cuts.length;
  const g = beats && beats.confidence > .15 ? beats : null, long = shots.filter(s => s.dur > .35), share = t => long.filter(t).length / Math.max(1, long.length);
  const p = { name, duration, shots: shots.length ? shots.map(s => s.dur) : [duration], transitions: cuts.length ? mix : { corte: 1 }, bpm: g?.bpm ?? null,
    onBeat: g && cuts.length ? cuts.filter(c => Math.abs(nearestBeat(g, c.time) - c.time) < .09).length / cuts.length : 0,
    zoomIn: share(s => s.zoom > .025), zoomOut: share(s => s.zoom < -.025), pan: share(s => Math.hypot(s.x, s.y) > .06), look: f.length ? lookOf(f) : null, textY: .28, filter: 'original' };
  const avg = average(p);
  p.template = avg >= 3.2 && (p.look?.sat ?? .3) < .3 ? 'lujo' : avg < .8 ? 'impacto' : avg < 1.6 ? 'contorno' : 'limpio';
  return p;
}
export const average = p => sum(p.shots) / p.shots.length;
export const paceName = v => v < .8 ? 'Muy rápido' : v < 1.6 ? 'Rápido' : v < 3.2 ? 'Medio' : 'Pausado';
export function findings(p) {
  const pc = v => Math.round(v * 100) + '\u00a0%', out = [['Ritmo', `${paceName(average(p))}: ${p.shots.length} ${p.shots.length === 1 ? 'toma' : 'tomas'} de ${average(p).toFixed(1)} s en promedio`]];
  if (p.shots.length >= 6) {
    const k = p.shots.length / 3 | 0, a = sum(p.shots.slice(0, k)), b = sum(p.shots.slice(-k));
    out.push(['Estructura', b < a * .75 ? 'Acelera hacia el final' : b > a * 1.35 ? 'Empieza rápido y se calma' : 'Ritmo parejo de principio a fin']);
  }
  out.push(['Transiciones', Object.entries(p.transitions).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${TRANSITIONS[k]} ${pc(v)}`).join(', ')]);
  if (p.bpm) out.push(['Música', `${Math.round(p.bpm)} pulsos por minuto; ${pc(p.onBeat)} de los cortes caen en el pulso`]);
  const mv = [['acercar', p.zoomIn], ['alejar', p.zoomOut], ['paneo', p.pan]].filter(v => v[1] > .1);
  out.push(['Cámara', mv.length ? mv.map(v => `${v[0]} en ${pc(v[1])} de las tomas`).join(', ') : 'Casi siempre quieta']);
  if (p.look) out.push(['Color', [p.look.luma < .32 ? 'oscuro' : p.look.luma > .58 ? 'luminoso' : 'luz media', p.look.sat < .2 ? 'poco color' : p.look.sat > .45 ? 'color intenso' : 'color natural',
    ...(p.look.warm > .06 ? ['cálido'] : p.look.warm < -.04 ? ['frío'] : [])].join(', ')]);
  return out;
}
export const TRANSITIONS = Object.fromEntries(Object.entries(CUTS).map(([k, v]) => [k, v[0]])), TR_TIME = Object.fromEntries(Object.entries(CUTS).map(([k, v]) => [k, v[1]]));
export { FILTERS };
const st = (name, info, duration, shots, transitions, onBeat, zoomIn, zoomOut, look, textY, template, filter = 'original') =>
  ({ name, info, duration, shots, transitions, onBeat, zoomIn, zoomOut, pan: 0, bpm: null, look: look && { luma: look[0], contrast: look[1], sat: look[2], warm: look[3] }, textY, template, filter });
export const STYLES = {
  dinamico: st('Dinámico', 'Cortes rápidos al ritmo y zooms con fuerza', 15, [1, .8, .8, .5, .5, 1, .8, .5, .5, .5, 1, .8, .5, .5, 1.2], { corte: .65, zoom: .2, blanco: .15 }, 1, .6, 0, [.46, .24, .42, .03], .28, 'impacto'),
  producto: st('Producto', 'Un detalle por toma, limpio y claro', 18, [1.8, 1.6, 1.6, 1.4, 1.4, 1.8, 1.6, 2.2], { corte: .75, deslizar: .25 }, .9, .5, .2, [.55, .2, .35, .02], .24, 'contorno'),
  nostalgia: st('Nostalgia 2000', 'Cámara digital vieja, destellos y letra retro', 15, [1.6, 1, 1, .7, .7, 1.4, 1, .7, .7, 1.8], { corte: .6, blanco: .4 }, .9, .4, 0, [.5, .22, .36, .06], .7, 'retro', 'digital'),
  lujo: st('Lujo', 'Tomas largas, disolvencias y letras finas', 20, [3.2, 2.8, 3, 2.4, 2.8, 3.4], { disolver: .6, negro: .25, corte: .15 }, .6, .8, 0, [.32, .26, .22, .05], .5, 'lujo', 'lujo'),
  cine: st('Cinematográfico', 'Ritmo pausado, contraste y movimiento suave', 25, [3.6, 2.6, 2.2, 3, 2.2, 2, 3.8], { corte: .6, disolver: .3, negro: .1 }, .5, .5, .2, [.36, .25, .3, .04], .5, 'limpio', 'cine'),
  cercano: st('Cercano', 'Cortes simples y texto resaltado', 20, [2, 2.4, 1.8, 2.2, 1.8, 2.4, 2], { corte: 1 }, .3, .3, 0, null, .3, 'resaltado'),
};

// ── Tus clips ────────────────────────────────────────────────────────────
const W = .5;
export function studyClip(f, duration) {
  const cuts = findCuts(f).map(c => c.time), sharp = f.map(v => v.sharp).sort((a, b) => a - b), best = Math.max(1e-4, sharp[Math.max(0, sharp.length - 1 - (f.length / 20 | 0))] || 1e-4), moments = [];
  for (let w = 0; w < Math.max(1, Math.floor(duration / W)); w++) {
    const inside = f.filter(v => v.time >= w * W && v.time < (w + 1) * W), n = Math.max(1, inside.length), pairs = inside.slice(1).map((v, i) => [inside[i], v]), mv = pairs.map(p => motion(...p)), m = Math.max(1, mv.length);
    const mx = sum(mv.map(v => v.x)) / m, my = sum(mv.map(v => v.y)) / m, speed = sum(mv.map(v => Math.hypot(v.x, v.y) + Math.abs(v.zoom) * .5)) / m;
    const shake = Math.sqrt(sum(mv.map(v => (v.x - mx) ** 2 + (v.y - my) ** 2)) / m), luma = sum(inside.map(v => v.mean)) / n, act = sum(pairs.map(p => difference(...p))) / Math.max(1, n - 1);
    let s = .36 * Math.min(1, sum(inside.map(v => v.sharp)) / n / best) + .2 * (1 - Math.min(1, Math.abs(luma - .48) / .48)) + .22 * Math.min(1, speed * 1.6 + act * 6) + .08 - .5 * clamp(shake - .25, 0, 1);
    if (luma < .05 || luma > .95) s *= .2;
    const pull = v => .5 + ((inside.length ? v : .5) - .5) * 1.2;
    moments.push({ t: w * W, s: clamp(s, 0, 1), m: speed, x: clamp(pull(sum(inside.map(v => v.fx)) / n), 0, 1), y: clamp(pull(sum(inside.map(v => v.fy)) / n), 0, 1) });
  }
  return { duration, moments, look: f.length ? lookOf(f) : { luma: .45, contrast: .2, sat: .3, warm: 0 }, cuts };
}
const within = (a, s, len) => a.moments.filter(m => m.t + W > s + .01 && m.t < s + len - .01), avgOf = (l, k, d) => l.length ? sum(l.map(v => v[k])) / l.length : d;
const scoreOf = (a, s, len) => avgOf(within(a, s, len), 's', 0) * (a.cuts.some(c => c > s + .08 && c < s + len - .08) ? .5 : 1);
export const focusOf = (a, s, len) => { const l = a ? within(a, s, len) : []; return { x: avgOf(l, 'x', .5), y: avgOf(l, 'y', .5) }; };

// ── Proyecto ─────────────────────────────────────────────────────────────
export const ASPECTS = { '9:16': [1080, 1920], '4:5': [1080, 1350], '1:1': [1080, 1080], '16:9': [1920, 1080] };
export const newClip = (asset, s, d) => ({ id: uid(), asset, s, d, rate: 1, x: 0, y: 0, scale: 1, filter: 'original', adj: {}, fx: 'no', tr: 'corte', trd: 0, vol: 1 });
export const newProject = name => ({ id: uid(), name, aspect: '9:16', clips: [], texts: [], layers: [], fx: [], sounds: [], grade: { filter: 'original', adj: {} }, music: null, assets: {}, updated: Date.now() });
/** Completa los proyectos hechos antes de que existieran capas, efectos y sonidos. */
export function norm(p) { for (const k of ['layers', 'fx', 'sounds']) p[k] ||= []; p.grade ||= { filter: 'original', adj: {} }; return p; }
/** Posición de un elemento en el segundo l desde que aparece, con sus fotogramas clave. */
export const KEYS = ['x', 'y', 'scale', 'rot', 'op'];
export function pose(o, l) {
  const base = { x: o.x || 0, y: o.y || 0, scale: o.scale ?? 1, rot: o.rot || 0, op: o.op ?? 1 }, k = o.kf; if (!k?.length) return base;
  if (l <= k[0].t) return { ...base, ...k[0] }; const n = k.at(-1); if (l >= n.t) return { ...base, ...n };
  const i = k.findIndex(q => q.t > l) - 1, a = k[i], b = k[i + 1], x = (l - a.t) / Math.max(1e-4, b.t - a.t), e = x * x * (3 - 2 * x), out = {}; for (const q of KEYS) out[q] = a[q] + (b[q] - a[q]) * e; return out;
}
/** Guarda la posición actual como fotograma clave (o cambia el que ya esté ahí). */
export function setKey(o, l, patch = {}) { const v = { ...pose(o, l), ...patch, t: l }, k = (o.kf || []).filter(q => Math.abs(q.t - l) > .05); k.push({ t: l, ...Object.fromEntries(KEYS.map(q => [q, v[q]])) }); o.kf = k.sort((a, b) => a.t - b.t); }
export const len = c => c.d / c.rate;
/** Inicio de cada clip y duración total. */
export function layout(p) { let t = 0; const at = p.clips.map(c => { const v = t; t += len(c); return v; }); return { at, total: t }; }
export function transitionAt(p, i) {
  const c = p.clips[i], q = p.clips[i - 1];
  return !q || c.tr === 'corte' ? 0 : Math.min(c.trd || TR_TIME[c.tr], Math.min(len(c), len(q)) * .5);
}
export function reframe(a, aspect, f) {
  const [W, H] = ASPECTS[aspect], k = Math.max(W / a.w, H / a.h), w = a.w * k / W, h = a.h * k / H;
  return { x: clamp((.5 - f.x) * w, -(w - 1) / 2, (w - 1) / 2) || 0, y: clamp((.5 - f.y) * h, -(h - 1) / 2, (h - 1) / 2) || 0 };
}
export function reframeAll(p) { for (const c of p.clips) { const a = p.assets[c.asset]; Object.assign(c, reframe(a, p.aspect, focusOf(a.study, c.s, c.d))); } }
function plan(style, target, factor) {
  const s = style.shots, n = Math.max(1, Math.round(target / Math.max(.3, average(style) * factor)));
  let out = Array.from({ length: n }, (_, i) => s[Math.min(s.length - 1, (i + .5) / n * s.length | 0)]);
  const k = target / sum(out); out = out.map(v => Math.max(.3, v * k));
  const e = sum(out) / target; return out.map(v => v / e);
}
function snap(lengths, g, target) {
  const beat = 60 / g.bpm, sub = target / lengths.length < beat * 1.2 ? 2 : 1, cuts = []; let t = 0, prev = 0;
  for (const l of lengths.slice(0, -1)) {
    t += l; let s = nearestBeat(g, t, sub);
    while (s < prev + .299) s += beat / sub;
    if (s > target - .3) break;
    cuts.push(s); prev = s;
  }
  const e = [0, ...cuts, target]; return e.slice(1).map((v, i) => v - e[i]);
}
const quota = (share, n, off = 0) => { const k = Math.round(clamp(share, 0, 1) * n); return new Set(Array.from({ length: k }, (_, i) => Math.min(n - 1, (i + off) * n / k | 0))); };
function transitionPlan(style, n, variant) {
  if (variant === 'limpia') return Array(n).fill('corte');
  const r = { ...style.transitions }; if (variant === 'intensa' && r.corte > .8) r.zoom = (r.zoom || 0) + .25;
  const keys = Object.keys(r).sort(), total = sum(Object.values(r)), debt = {};
  return Array.from({ length: n }, () => { for (const k of keys) debt[k] = (debt[k] || 0) + r[k] / total; const best = keys.reduce((a, b) => debt[b] > debt[a] ? b : a); debt[best]--; return best; });
}
export function adjustToward(from, to, k = .6) {
  return { exp: clamp((to.luma - from.luma) * 1.6 * k, -.4, .4), con: clamp((to.contrast - from.contrast) * 2.2 * k, -.4, .4), sat: clamp((to.sat - from.sat) * 1.4 * k, -.6, .5), temp: clamp((to.warm - from.warm) * 2.5 * k, -.5, .5) };
}
export const VARIANTS = { fiel: ['Fiel al estilo', 'Mismo ritmo y transiciones', 1], intensa: ['Más intensa', 'Cortes cortos y golpes de zoom', .7], limpia: ['Más limpia', 'Tomas largas y cortes simples', 1.4] };
/** Arma una edición completa y editable. `base` trae los archivos, el formato y la música. */
export function propose({ base, style, target, texts, variant }) {
  const p = structuredClone(base), footage = Object.entries(p.assets).filter(([, a]) => a.role === 'propio').map(([id, a]) => ({ id, ...a })), notes = [];
  if (!footage.length) throw new Error('Sube al menos un video o una foto.');
  const g = p.music && p.assets[p.music.asset].beats, beats = g && g.confidence > .15 ? g : null;
  let lengths = plan(style, target, VARIANTS[variant][2]); if (beats) lengths = snap(lengths, beats, target);
  notes.push(`${lengths.length} tomas de ${(target / lengths.length).toFixed(1)} s en promedio, con el ritmo de «${style.name}».`);
  if (beats) notes.push(`Los cortes caen en el pulso de la música (${Math.round(beats.bpm)} por minuto).`);
  const used = {}, uses = {}; let last = null, repeated = 0; const avg = average(style);
  p.clips = lengths.map((L, i) => {
    let best = null;
    for (const a of footage) {
      const still = a.kind === 'foto', rate = still ? 1 : clamp(a.dur / L, .5, 1), need = still ? L : Math.min(L * rate, a.dur), pen = .13 * (uses[a.id] || 0) + (a.id === last && footage.length > 1 ? .3 : 0), short = still ? 0 : Math.max(0, L * rate - a.dur) / L;
      for (let s = 0; s === 0 || (!still && s + need <= a.dur + 1e-6); s += .25) {
        const over = !still && (used[a.id] || []).some(r => Math.min(r[1], s + need) - Math.max(r[0], s) > .1);
        let v = a.study ? scoreOf(a.study, still ? 0 : s, still ? .5 : need) : .4;
        if (L < avg * .8 && a.study) v += Math.min(.15, avgOf(within(a.study, s, need), 'm', 0) * .3);
        if (i) v -= pen; v -= (over ? .6 : 0) + short * 2 + (1 - rate) * .4;
        if (!best || v > best.v + 1e-9) best = { a, s, need, v, over: over || (still && uses[a.id] > 0) };
      }
    }
    if (best.over) repeated++;
    (used[best.a.id] ||= []).push([best.s, best.s + best.need]); uses[best.a.id] = (uses[best.a.id] || 0) + 1; last = best.a.id;
    const c = newClip(best.a.id, best.s, best.need); c.rate = best.need / L; return c;
  });
  const n = Object.keys(uses).length; notes.push(`Usé ${n} de tus ${footage.length} archivos. Abre con el momento que mejor nota sacó.`);
  if (repeated) notes.push(`Faltó material y repetí ${repeated} momentos. Con más clips queda más variado.`);
  const kinds = transitionPlan(style, p.clips.length - 1, variant), zin = quota(variant === 'intensa' ? Math.max(.5, style.zoomIn) : style.zoomIn, p.clips.length), zout = quota(style.zoomOut, p.clips.length, .5);
  p.clips.forEach((c, i) => {
    const a = p.assets[c.asset], still = a.kind === 'foto';
    if (i) { c.tr = kinds[i - 1]; c.trd = Math.min(TR_TIME[c.tr], len(c) * .4); }
    if (zin.has(i) || (still && !zout.has(i))) c.fx = variant === 'intensa' && len(c) < 1.1 && !still ? 'golpe' : 'acercar'; else if (zout.has(i)) c.fx = 'alejar';
    if (style.look && a.study) c.adj = adjustToward(a.study.look, style.look);
    c.filter = style.filter; Object.assign(c, reframe(a, p.aspect, focusOf(a.study, c.s, c.d)));
    if (p.music) c.vol = .12;
  });
  const fx = kinds.filter(k => k !== 'corte').length; notes.push(fx ? `${fx} transiciones con efecto y ${kinds.length - fx} cortes directos.` : 'Solo cortes directos.');
  if (p.music) notes.push('Bajé el sonido original para que se oiga la música.');
  p.texts = placeTexts(texts, style, p); dress(p, style); if (p.fx.length) notes.push(`Agregué el efecto «${EFFECTS[p.fx[0].kind][0]}» para dar ambiente. Lo puedes quitar en la línea de tiempo.`); return { project: p, notes };
}
/** Efecto de ambiente que acompaña a algunos estilos. */
function dress(p, style) { norm(p); const k = style === STYLES.nostalgia ? 'digicam' : style === STYLES.lujo ? 'brillo' : null, total = layout(p).total; p.fx = p.fx.filter(f => !f.auto); if (k && total) p.fx.push(newFx(k, 0, total, { auto: 1, amt: k === 'brillo' ? .3 : .6 })); }
export const newFx = (kind, start, dur, o) => ({ id: uid(), kind, start, dur, amt: EFFECTS[kind][2], ...o });
export function placeTexts(list, style, p) {
  const texts = list.map(t => t.trim()).filter(Boolean), { at, total } = layout(p), slot = total / Math.max(1, texts.length), out = [];
  texts.forEach((text, i) => {
    const ideal = i * slot, prev = out.at(-1), near = at.reduce((a, b) => Math.abs(b - ideal) < Math.abs(a - ideal) ? b : a, at[0] ?? 0);
    const start = i ? Math.max(prev ? prev.start + prev.dur : 0, Math.abs(near - ideal) < slot * .4 ? near : ideal) : 0;
    const dur = Math.min(clamp(.9 + text.length * .055, 1.4, 5), total - start, Math.max(.6, slot * .95));
    if (dur > .3) out.push({ id: uid(), text, start, dur, tpl: style.template, y: clamp(style.textY, .16, .76), size: 1 });
  });
  return out;
}
export function splitAt(p, t) {
  const { at } = layout(p), i = p.clips.findIndex((c, k) => t > at[k] + .05 && t < at[k] + len(c) - .05); if (i < 0) return -1;
  const a = p.clips[i], cut = (t - at[i]) * a.rate, b = { ...structuredClone(a), id: uid(), s: a.s + cut, d: a.d - cut, tr: 'corte', trd: 0 };
  if (a.kf?.length) { const l = cut / a.rate, v = pose(a, l), key = t => ({ t, ...Object.fromEntries(KEYS.map(k => [k, v[k]])) }); b.kf = [key(0), ...a.kf.filter(k => k.t > l + .05).map(k => ({ ...k, t: k.t - l }))]; a.kf = [...a.kf.filter(k => k.t < l - .05), key(l)]; }
  b.ain = 'no'; a.aout = 'no'; a.d = cut; p.clips.splice(i + 1, 0, b); return i + 1;
}
export function limitTo(p, max) {
  const { at } = layout(p); p.clips = p.clips.filter((c, i) => at[i] < max - .2);
  const i = p.clips.length - 1; if (i >= 0 && at[i] + len(p.clips[i]) > max) p.clips[i].d = (max - at[i]) * p.clips[i].rate;
  for (const k of ['texts', 'layers', 'fx', 'sounds']) { if (!p[k]) continue; p[k] = p[k].filter(t => t.start < max - .2); for (const t of p[k]) t.dur = Math.min(t.dur, max - t.start); }
}
export function syncToBeat(p) {
  const g = p.music && p.assets[p.music.asset].beats; if (!g || g.confidence < .12) return -1;
  const total = layout(p).total, beat = 60 / g.bpm, sub = total / p.clips.length < beat * 1.2 ? 2 : 1, step = beat / sub; let t = 0, n = 0;
  for (const c of p.clips) {
    const a = p.assets[c.asset], max = a.kind === 'foto' ? Infinity : (a.dur - c.s) / c.rate; let e = nearestBeat(g, t + len(c), sub);
    while (e < t + .25) e += step; while (e - t > max + 1e-6 && e - step >= t + .25) e -= step;
    if (e - t <= max + 1e-6) { if (Math.abs(e - t - len(c)) > .005) n++; c.d = (e - t) * c.rate; }
    t += len(c);
  }
  return n;
}
export function removeBoring(p) {
  const all = p.clips.flatMap(c => p.assets[c.asset].study?.moments.map(m => m.s) || []).sort((a, b) => a - b); if (all.length < 4) return 0;
  const before = layout(p).total, limit = Math.min(all[all.length >> 1] * .82, all[all.length * .3 | 0] + 1e-9), out = [];
  for (const c of p.clips) {
    const a = p.assets[c.asset]; if (a.kind === 'foto' || !a.study || len(c) <= 1.2) { out.push(c); continue; }
    const keep = [], end = c.s + c.d;
    for (let s = c.s; s < end - .01; s += W) { const e = Math.min(end, s + W); if (scoreOf(a.study, s, e - s) >= limit) { const l = keep.at(-1); if (l && Math.abs(l[1] - s) < .01) l[1] = e; else keep.push([s, e]); } }
    keep.filter(k => k[1] - k[0] >= .75).forEach((k, i) => out.push({ ...structuredClone(c), id: i ? uid() : c.id, s: k[0], d: k[1] - k[0], ...(i ? { tr: 'corte', trd: 0 } : {}) }));
  }
  if (out.length) p.clips = out; return before - layout(p).total;
}
export function restyle(p, style) {
  const avg = average(style), out = [];
  for (const c of p.clips) { const n = len(c) > Math.max(avg * 1.8, .8) ? clamp(Math.round(len(c) / avg), 2, 40) : 1; for (let i = 0; i < n; i++) out.push({ ...structuredClone(c), id: i ? uid() : c.id, d: c.d / n, s: c.s + c.d / n * i }); }
  const kinds = transitionPlan(style, Math.max(0, out.length - 1), 'fiel'), z = quota(style.zoomIn, out.length);
  out.forEach((c, i) => { c.fx = z.has(i) ? 'acercar' : 'no'; c.filter = style.filter; c.tr = i ? kinds[i - 1] : 'corte'; c.trd = i ? Math.min(TR_TIME[c.tr], len(c) * .4) : 0; const a = p.assets[c.asset]; if (style.look && a.study) c.adj = adjustToward(a.study.look, style.look); });
  p.clips = out; for (const t of p.texts) t.tpl = style.template; dress(p, style);
}

// ── Asistente ────────────────────────────────────────────────────────────
export const EXAMPLES = ['Haz que parezca un anuncio de lujo', 'Corta las partes aburridas', 'Sincroniza los cortes con la música', 'Máximo 20 segundos', 'Agrega el texto “Disponible hoy”', 'Ponle fugas de luz y grano'];
/** Aplica una instrucción en español. Devuelve lo que hizo; si no entiende, lo dice. */
export function instruct(p, input, reference) {
  const quoted = [...input.matchAll(/[“"«]([^”"»]{1,120})[”"»]/g)].map(m => m[1].trim()).filter(Boolean); let bare = input; for (const q of quoted) bare = bare.replace(q, ' ');
  const t = bare.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), has = (...w) => w.some(x => t.includes(x)), done = [];
  const styled = (k, s = STYLES[k]) => { restyle(p, s); done.push(`Apliqué el estilo ${s.name}.`); };
  if (has('referencia', 'parecido a', 'como este video')) reference ? styled('', reference) : done.push('Este proyecto no tiene video de referencia. Súbelo desde «Crear con IA».');
  else if (has('lujo', 'elegante', 'premium')) styled('lujo'); else if (has('dinamic', 'energic', 'movid', 'viral')) styled('dinamico'); else if (has('cine', 'pelicula')) styled('cine');
  else if (has('nostalgi', 'retro', '2000', 'y2k', 'camara digital')) styled('nostalgia'); else if (has('natural', 'cercan', 'casero')) styled('cercano');
  if (has('aburrid', 'partes malas', 'partes lentas', 'lo que sobra')) { const s = removeBoring(p); done.push(s > .2 ? `Quité ${s.toFixed(1)} s de momentos flojos.` : 'No encontré partes que valga la pena quitar.'); }
  if (quoted.length) { p.texts.push(...placeTexts(quoted, reference || STYLES.producto, p)); done.push(quoted.length > 1 ? 'Agregué los textos.' : 'Agregué el texto.'); }
  const asp = has('9:16', 'vertical', 'reel', 'tiktok', 'historia') ? '9:16' : has('16:9', 'horizontal', 'youtube') ? '16:9' : has('1:1', 'cuadrad') ? '1:1' : has('4:5') ? '4:5' : null;
  if (asp && asp !== p.aspect) { p.aspect = asp; reframeAll(p); done.push(`Cambié el formato a ${asp}.`); }
  const fil = has('blanco y negro') ? 'mono' : has('vintage') ? 'vintage' : has('mas calid', 'tonos calid') ? 'calido' : has('mas fri', 'tonos fri') ? 'frio' : has('sin filtro', 'quita el filtro') ? 'original' : null;
  if (fil) { for (const c of p.clips) c.filter = fil; done.push(fil === 'original' ? 'Quité el filtro.' : `Puse el filtro ${FILTERS[fil]}.`); }
  if (has('camara lenta')) { for (const c of p.clips) if (p.assets[c.asset].kind !== 'foto') c.rate = .5; done.push('Puse los clips en cámara lenta.'); }
  if (has('sin transiciones', 'solo cortes')) { for (const c of p.clips) { c.tr = 'corte'; c.trd = 0; } done.push('Dejé solo cortes directos.'); }
  if (has('sonido original', 'silencia los videos')) { for (const c of p.clips) c.vol = 0; done.push('Silencié el sonido de los videos.'); }
  if (has('sincroniz', 'al ritmo', 'con la musica', 'al beat')) { const n = p.music ? syncToBeat(p) : -2; done.push(n === -2 ? 'Primero agrega música.' : n < 0 ? 'No encontré un pulso claro en esa música.' : `Ajusté ${n} cortes al pulso.`); }
  const named = [['digicam', 'fecha', 'digicam'], ['vhs', 'vhs', 'cinta'], ['super8', 'super 8', 'super ocho'], ['grano', 'grano'], ['tv', 'tele vieja', 'televisor'], ['brillo', 'brillo', 'glow'], ['sueno', 'sueno', 'sonad'], ['fuga', 'fuga de luz', 'fugas de luz'], ['destellos', 'destello', 'chispas'], ['bokeh', 'bokeh', 'luces de fondo'], ['glitch', 'glitch', 'falla'], ['pixel', 'pixel'], ['barras', 'barras'], ['marco', 'marco'], ['neon', 'neon'], ['comic', 'comic'], ['lluvia', 'lluvia'], ['nieve', 'nieve'], ['corazones', 'corazones'], ['confeti', 'confeti'], ['espejo', 'espejo'], ['triple', 'pantalla triple'], ['sacudida', 'sacudida'], ['pulso', 'pulso']];
  if (has('quita los efectos', 'sin efectos', 'quitar efectos')) { norm(p).fx = []; done.push('Quité los efectos.'); }
  else if (!has('nostalgi', 'lujo')) for (const [k, ...w] of named) if (has(...w)) { norm(p).fx = p.fx.filter(f => f.kind !== k); p.fx.push(newFx(k, 0, layout(p).total)); done.push(`Agregué el efecto ${EFFECTS[k][0]} a todo el video.`); }
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*(segundos?|segs?|s|minutos?|min)\b/);
  if (m) { const s = parseFloat(m[1].replace(',', '.')) * (m[2][0] === 'm' ? 60 : 1), now = layout(p).total; if (now > s) { limitTo(p, s); done.push(`Quedó en ${Math.round(layout(p).total)} segundos.`); } else done.push(`Ya dura menos de ${Math.round(s)} segundos.`); }
  return done.length ? done : ['No entendí esa instrucción. Prueba con una de los ejemplos.'];
}

// ── Bases musicales ──────────────────────────────────────────────────────
export const GROOVES = { urbano: ['Base urbana', 96], electronico: ['Base electrónica', 124], calmado: ['Base calmada', 80] };
export function groove(kind, seconds, rate = 44100) {
  const n = seconds * rate | 0, out = new Float32Array(n), beat = 60 / GROOVES[kind][1]; let z = 123456789; const TAU = 2 * Math.PI;
  const noise = () => { z ^= z << 13; z ^= z >>> 17; z ^= z << 5; return (z >>> 0) / 2147483648 - 1; };
  const add = (t, l, f) => { const a = t * rate | 0; for (let i = a; i < Math.min(n, a + (l * rate | 0)); i++) out[i] += f((i - a) / rate); };
  const kick = t => add(t, .35, x => Math.sin(TAU * (48 * x + 7 * (1 - Math.exp(-x * 28)))) * Math.exp(-x * 9) * .8), snare = t => add(t, .2, x => (noise() * .35 + Math.sin(TAU * 190 * x) * .25) * Math.exp(-x * 20));
  const hat = (t, v) => { let l = 0; add(t, .06, x => { const q = noise(), h = q - l; l = q; return h * Math.exp(-x * 70) * v; }); };
  const note = (t, f, l, v) => add(t, l, x => (Math.sin(TAU * f * x) + .35 * Math.sin(2 * TAU * f * x)) * Math.min(1, x / .01) * Math.exp(-x * 2.2 / l) * Math.min(1, (l - x) / .03) * v);
  const roots = [55, 43.65, 65.41, 49];
  for (let b = 0; b * beat * 4 < seconds; b++) {
    const t = b * beat * 4, r = roots[b % 4], calm = kind === 'calmado';
    if (kind === 'urbano') { [0, 1.5, 2, 3.5].forEach(k => kick(t + k * beat)); [1, 3].forEach(k => snare(t + k * beat)); for (let e = 0; e < 8; e++) hat(t + e * beat / 2, e % 2 ? .09 : .16); note(t, r, beat * 1.4, .32); note(t + beat * 2, r, beat * 1.2, .28); }
    if (kind === 'electronico') { for (let k = 0; k < 4; k++) { kick(t + k * beat); hat(t + (k + .5) * beat, .2); } [1, 3].forEach(k => snare(t + k * beat)); for (let e = 1; e < 8; e += 2) note(t + e * beat / 2, r * 2, beat * .42, .24); }
    if (calm) { kick(t); kick(t + beat * 2.5); snare(t + beat * 2); for (let e = 0; e < 4; e++) hat(t + e * beat, .07); note(t, r, beat * 3.6, .26); }
    [r * 4, r * 4 * (b % 4 ? 1.2599 : 1.1892), r * 6].forEach((f, k) => note(t + (calm ? k * beat * .5 : 0), f, beat * 3.8, .055));
  }
  let top = 0; for (const v of out) top = Math.max(top, Math.abs(v)); for (let i = 0; i < n; i++) out[i] *= .85 / (top || 1);
  return out;
}
