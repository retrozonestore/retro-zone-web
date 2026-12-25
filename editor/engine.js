// Lee, dibuja, reproduce y exporta video dentro del navegador. Nada sale del teléfono.
import * as MB from './mediabunny.min.mjs';
import { ASPECTS, clamp, features, layout, len, transitionAt, findBeats, pose } from './brain.js';
import { LOOKS, bake, colored, colorKey } from './color.js';
import { VERT, FULL, CLIP, CUT, POST, EFFECTS, STICKERS, TEXTS, FONTS, cutId, fxId, enter, loop, styleOf, fontReady, loadFont, stickerFonts, seen, speedAt } from './fx.js';

export const files = new Map();                 // id del recurso → archivo
const media = new Map();                        // id → { input, track, audio, photo, sound }
const canvas2d = (w, h, often) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: !!often })]; };

async function open(id) {
  if (media.has(id)) return media.get(id);
  const job = (async () => {
    const file = files.get(id); if (!file) throw new Error('Falta el archivo de un clip.');
    if (/^image\//.test(file.type) || /\.(jpe?g|png|heic|webp)$/i.test(file.name || '')) return { photo: await loadPhoto(file) };
    const input = new MB.Input({ formats: MB.ALL_FORMATS, source: new MB.BlobSource(file) });
    return { input, track: await input.getPrimaryVideoTrack().catch(() => null), audio: await input.getPrimaryAudioTrack().catch(() => null) };
  })();
  media.set(id, job); job.catch(() => media.delete(id)); return job;
}
async function loadPhoto(file) {
  const url = URL.createObjectURL(file), img = new Image(); img.src = url;
  try { await img.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
  const k = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight)), [c, x] = canvas2d(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k));
  x.drawImage(img, 0, 0, c.width, c.height); return c;
}
export function forget(id) { const m = media.get(id); media.delete(id); files.delete(id); Promise.resolve(m).then(v => v?.input?.dispose?.()).catch(() => {}); }

/** Datos básicos de un archivo recién subido. */
export async function inspect(id, asAudio) {
  const m = await open(id), name = (files.get(id).name || 'Clip').replace(/\.[^.]+$/, '');
  if (m.photo && !asAudio) return { name, kind: 'foto', dur: 0, w: m.photo.width, h: m.photo.height };
  if (!asAudio && m.track) {
    if (!await m.track.canDecode()) throw new Error(`Este navegador no puede leer «${name}». Prueba con un video grabado en H.264.`);
    return { name, kind: 'video', dur: await m.track.computeDuration(), w: m.track.displayWidth, h: m.track.displayHeight, sound: !!m.audio };
  }
  const s = await sound(id); if (!s) throw new Error(`«${name}» no tiene sonido.`);
  return { name, kind: 'audio', dur: s.duration, sound: true };
}

// ── Sonido ───────────────────────────────────────────────────────────────
let live; export const audioContext = () => live ||= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
export async function sound(id) {
  const m = await open(id); if (m.sound !== undefined) return m.sound;
  let out = null;
  try {
    if (m.audio && await m.audio.canDecode()) {
      const parts = []; let frames = 0, rate = 0, channels = 1;
      for await (const { buffer, timestamp } of new MB.AudioBufferSink(m.audio).buffers()) { parts.push([buffer, timestamp]); rate = buffer.sampleRate; channels = Math.max(channels, Math.min(2, buffer.numberOfChannels)); frames = Math.max(frames, Math.round((timestamp + buffer.duration) * rate)); }
      if (parts.length) { out = new AudioBuffer({ length: frames, numberOfChannels: channels, sampleRate: rate }); for (const [b, t] of parts) for (let c = 0; c < channels; c++) { const at = Math.round(t * rate), d = b.getChannelData(Math.min(c, b.numberOfChannels - 1)); if (at >= 0 && at < frames) out.copyToChannel(d, c, at); } }
    }
  } catch (e) { console.warn('audio', e); }
  // Safari antiguo no trae AudioDecoder: ahí se decodifica el archivo completo.
  if (!out) try { out = await audioContext().decodeAudioData(await files.get(id).arrayBuffer()); } catch { out = null; }
  m.sound = out; return out;
}
export async function beatsOf(id) {
  const s = await sound(id); if (!s) return null;
  const rate = 22050, ctx = new OfflineAudioContext(1, Math.max(1, Math.ceil(Math.min(s.duration, 180) * rate)), rate), n = ctx.createBufferSource();
  n.buffer = s; n.connect(ctx.destination); n.start(); return findBeats((await ctx.startRendering()).getChannelData(0), rate);
}
export function wavFile(samples, rate, name) {
  const b = new DataView(new ArrayBuffer(44 + samples.length * 2)), str = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); b.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); str(36, 'data'); b.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) b.setInt16(44 + i * 2, clamp(samples[i], -1, 1) * 32767, true);
  return new File([b.buffer], name + '.wav', { type: 'audio/wav' });
}
/** Evita que el sonido se sature cuando suenan varias pistas a la vez. */
const limiter = (ctx, dest) => { const c = ctx.createDynamicsCompressor(); c.threshold.value = -4; c.knee.value = 3; c.ratio.value = 20; c.attack.value = .002; c.release.value = .12; const g = ctx.createGain(); g.gain.value = .9; c.connect(g).connect(dest); return c; };
/** Cadena de voz: filtros sencillos que cambian el carácter del sonido. */
function chain(ctx, kind, dest) {
  const q = (type, f, g = 0, Q = .8) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.gain.value = g; n.Q.value = Q; return n; }, link = l => { l.reduce((a, b) => (a.connect(b), b)).connect(dest); return l[0]; };
  if (kind === 'voz') return link([q('highpass', 95), q('lowshelf', 230, -4), q('peaking', 3200, 5), q('highshelf', 8500, 3)]);
  if (kind === 'radio') return link([q('highpass', 320), q('peaking', 1500, 7), q('lowpass', 4200)]); if (kind === 'telefono') return link([q('highpass', 520), q('highpass', 520), q('peaking', 1700, 9), q('lowpass', 2700), q('lowpass', 2700)]);
  if (kind === 'grave') return link([q('lowshelf', 130, 9), q('highshelf', 6000, -3)]);
  if (kind === 'eco') { const i = ctx.createGain(), d = ctx.createDelay(1), g = ctx.createGain(), l = q('lowpass', 3200); d.delayTime.value = .24; g.gain.value = .36; i.connect(dest); i.connect(d); d.connect(l); l.connect(g); g.connect(d); g.connect(dest); return i; }
  return dest;
}
export const heard = p => !!(p.music || p.sounds?.length || p.clips.some(c => c.vol > 0 && p.assets[c.asset].sound) || p.layers?.some(c => c.asset && c.vol > 0 && p.assets[c.asset].sound));
/** Programa todo el sonido del proyecto desde el segundo `from`. */
async function schedule(p, ctx, dest, from, when) {
  const { at, total } = layout(p), nodes = [];
  const play = (buffer, start, offset, dur, o = {}) => {
    dur = Math.min(dur, total - start); const skip = Math.max(0, from - start), rate = o.rate || 1, vol = o.vol ?? 1; if (dur - skip <= .01 || vol <= 0) return;
    const n = ctx.createBufferSource(), g = ctx.createGain(), t = when + Math.max(0, start - from), left = dur - skip, stop = t + left, fi = Math.max(.012, Math.min(o.fi || 0, dur / 2)), fo = Math.max(o.end || .012, Math.min(o.fo || 0, dur / 2)), level = x => vol * clamp(x / fi, 0, 1) * clamp((dur - x) / fo, 0, 1);
    n.buffer = buffer; const steps = Math.max(2, Math.min(200, Math.ceil(left * 20))), env = new Float32Array(steps + 1); for (let i = 0; i <= steps; i++) env[i] = level(skip + left * i / steps);
    g.gain.setValueAtTime(env[0], t); if (o.fi || o.fo || o.end) { g.gain.setValueCurveAtTime(env, t, left); } else { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.012, left / 3)); g.gain.setValueAtTime(vol, Math.max(t + Math.min(.013, left / 2), stop - .012)); g.gain.linearRampToValueAtTime(0, stop); }
    let first = offset + skip * rate; if (o.curve && o.curve !== 'no') { const D = dur, k = Math.max(8, Math.min(256, Math.ceil(left * 30))), v = new Float32Array(k + 1); for (let i = 0; i <= k; i++) v[i] = rate * speedAt(o.curve, (skip + left * i / k) / D); n.playbackRate.setValueCurveAtTime(v, t, left); first = offset + seen(o.curve, skip / D) * D * rate; } else n.playbackRate.value = rate;
    n.connect(g).connect(chain(ctx, o.afx, o.bus || dest)); n.start(t, first); n.stop(stop + .02); nodes.push(n);
  };
  const talk = [];
  for (const [i, c] of p.clips.entries()) if (p.assets[c.asset].sound && c.vol > 0) { const s = await sound(c.asset); if (s) { play(s, at[i], c.s, Math.min(len(c), Math.max(0, s.duration - c.s) / c.rate), { rate: c.rate, curve: c.curve, vol: c.vol, fi: c.fi, fo: c.fo, afx: c.afx }); if (c.vol > .3) talk.push([at[i], at[i] + len(c)]); } }
  for (const c of p.layers || []) if (c.asset && p.assets[c.asset]?.sound && c.vol > 0) { const s = await sound(c.asset); if (s) play(s, c.start, c.s || 0, Math.min(c.dur, Math.max(0, s.duration - (c.s || 0)) / (c.rate || 1)), { rate: c.rate || 1, vol: c.vol }); }
  for (const c of p.sounds || []) { const s = await sound(c.asset); if (s) { play(s, c.start, c.s || 0, Math.min(c.dur, Math.max(0, s.duration - (c.s || 0))), c); if (c.kind === 'voz') talk.push([c.start, c.start + c.dur]); } }
  if (p.music) {
    const s = await sound(p.music.asset), m = p.music;
    if (s) {
      const bus = ctx.createGain(); bus.connect(dest);
      // Baja la música mientras alguien habla y la vuelve a subir.
      if (m.duck && talk.length) { const low = t => talk.some(([a, b]) => t > a - .15 && t < b + .1) ? .28 : 1, n = Math.max(2, Math.min(4000, Math.ceil((total - from) * 12))), v = new Float32Array(n + 1); let q = low(from); for (let i = 0; i <= n; i++) { q += (low(from + (total - from) * i / n) - q) * .3; v[i] = q; } if (total - from > .1) bus.gain.setValueCurveAtTime(v, when, total - from); }
      const a = m.s || 0, one = Math.max(.5, s.duration - a), all = m.loop === false ? Math.min(one, total) : total;
      for (let t = 0; t < all - .01; t += one) play(s, t, a, Math.min(one, all - t), { vol: m.vol, bus, fi: t ? 0 : m.fi, fo: t + one >= all - .01 ? m.fo ?? 1 : 0, afx: m.afx });
    }
  }
  return nodes;
}

// ── Cuadros ──────────────────────────────────────────────────────────────
/** Entrega el cuadro de un clip en cualquier instante, avanzando sin volver a empezar cuando puede. */
class Reader {
  constructor(id, limit) { this.id = id; this.limit = limit; this.cur = null; this.next = null; this.it = null; this.busy = Promise.resolve(); }
  frame(t) { return this.busy = this.busy.catch(() => {}).then(() => this.#frame(t)); }
  async #frame(t) {
    if (this.dead) return null;
    const m = await open(this.id); if (m.photo) return this.shown = m.photo, { canvas: m.photo, key: 'foto' };
    if (!m.track) return null;
    this.start ??= await m.track.getFirstTimestamp(); t = Math.max(this.start, t);
    if (!this.it || !this.cur || t < this.cur.timestamp - .001 || t - this.cur.timestamp > 1.2) {
      await this.#stop(); this.it = new MB.VideoSampleSink(m.track).samples(t); this.cur = (await this.it.next()).value || null; this.next = null;
      if (!this.cur) { this.cur = await new MB.VideoSampleSink(m.track).getSample(t); this.it = this.cur ? (async function* () {})() : null; }
    }
    while (this.cur) {
      this.next ||= (await this.it.next()).value || null;
      if (!this.next || this.next.timestamp > t + .001) break;
      this.cur.close(); this.cur = this.next; this.next = null;
    }
    if (!this.cur) return null;
    if (this.drawn !== this.cur.timestamp || !this.canvas) {
      const w = this.cur.displayWidth, h = this.cur.displayHeight, k = Math.min(1, this.limit / Math.min(w, h)), W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
      if (!this.canvas || this.canvas.width !== W || this.canvas.height !== H) [this.canvas, this.ctx] = canvas2d(W, H);
      this.cur.draw(this.ctx, 0, 0, W, H); this.drawn = this.cur.timestamp;
    }
    this.shown = this.canvas; return { canvas: this.canvas, key: this.drawn };
  }
  async #stop() { this.cur?.close(); this.next?.close(); this.cur = this.next = null; const it = this.it; this.it = null; await it?.return?.(); }
  close() { this.dead = true; this.busy = this.busy.catch(() => {}).then(() => this.#stop()).catch(() => {}); }
}
class Readers {
  constructor(limit) { this.limit = limit; this.map = new Map(); }
  get(c) { let r = this.map.get(c.id); if (r && r.id !== c.asset) { r.close(); r = null; } if (!r) this.map.set(c.id, r = new Reader(c.asset, this.limit)); return r; }
  keep(ids) { for (const [k, r] of this.map) if (!ids.has(k)) { r.close(); this.map.delete(k); } }
}

/** Recorre un video en pequeño para analizarlo y saca sus miniaturas. */
export async function scan(id, onProgress, alive = () => true) {
  const m = await open(id), small = (w, h) => { const k = 64 / Math.max(w, h); return [Math.max(16, Math.round(w * k / 2) * 2), Math.max(16, Math.round(h * k / 2) * 2)]; }, thumbs = [], frames = [];
  const thumb = src => { const [c, x] = canvas2d(Math.max(1, Math.round(72 * src.width / src.height)), 72); x.drawImage(src, 0, 0, c.width, 72); return c.toDataURL('image/jpeg', .6); };
  if (m.photo) { const [w, h] = small(m.photo.width, m.photo.height), [, x] = canvas2d(w, h, true); x.drawImage(m.photo, 0, 0, w, h); return { frames: [features(0, w, h, x.getImageData(0, 0, w, h).data)], thumbs: [{ t: 0, url: thumb(m.photo) }] }; }
  const dur = await m.track.computeDuration(), first = await m.track.getFirstTimestamp(), W = m.track.displayWidth, H = m.track.displayHeight, [w, h] = small(W, H), [mid, mx] = canvas2d(Math.max(2, Math.round(W * 144 / H)), 144), [, x] = canvas2d(w, h, true), every = Math.max(.6, dur / 24);
  let next = 0, nextThumb = 0, tick = performance.now();
  for await (const s of new MB.VideoSampleSink(m.track).samples()) {
    const t = s.timestamp - first;
    try {
      if (t < next - .002) continue; next = t + 1 / 15;
      s.draw(mx, 0, 0, mid.width, mid.height); x.drawImage(mid, 0, 0, w, h); frames.push(features(t, w, h, x.getImageData(0, 0, w, h).data));
      if (t >= nextThumb) { thumbs.push({ t, url: thumb(mid) }); nextThumb = t + every; }
    } finally { s.close(); }
    if (!alive()) throw new DOMException('Cancelado', 'AbortError');
    if (performance.now() - tick > 60) { onProgress?.(Math.min(1, t / dur)); await new Promise(r => setTimeout(r)); tick = performance.now(); }
  }
  if (!frames.length) throw new Error('No pude leer los cuadros de ese video.');
  return { frames, thumbs };
}

// ── Dibujo ───────────────────────────────────────────────────────────────
export { TEXTS };
/** LUT que la persona ha importado: id → tabla. */
export const luts = new Map();
/** Imagen de un texto. `shown` limita cuántas letras o palabras se ven, sin mover las demás. */
function textImage(t, W, H, shown) {
  const s = styleOf(t), px = s.size * (t.size || 1) * Math.min(W, H), str = (s.upper ? t.text.toUpperCase() : t.text) || ' ', [c, x] = canvas2d(4, 4), gap = (s.space || 0) * px, F = FONTS[s.font] || FONTS.poppins;
  const set = () => { x.font = `${F[2]} ${px}px "${F[1]}", "Helvetica Neue", Arial, sans-serif`; x.textBaseline = 'alphabetic'; }; set();
  const width = v => x.measureText(v).width + gap * v.length, lines = [];
  for (const par of str.split('\n')) { let line = ''; for (const w of par.split(' ')) { const n = line ? line + ' ' + w : w; if (line && width(n) > W * (s.width || .86)) { lines.push(line); line = w; } else line = n; } lines.push(line); }
  const lh = px * (s.lead || 1.14), pad = px * (s.glow ? .9 : .5), w = Math.max(...lines.map(width)), left = s.align === 'izq', right = s.align === 'der'; c.width = Math.ceil(w + pad * 2); c.height = Math.ceil(lh * lines.length + pad * 2); set();
  if (s.box) { x.fillStyle = s.box; x.globalAlpha = s.boxa ?? 1; x.beginPath(); const r = px * .16, X = pad - px * .28, Y = pad - px * .06, BW = w + px * .56, BH = lh * lines.length + px * .12; x.moveTo(X + r, Y); x.arcTo(X + BW, Y, X + BW, Y + BH, r); x.arcTo(X + BW, Y + BH, X, Y + BH, r); x.arcTo(X, Y + BH, X, Y, r); x.arcTo(X, Y, X + BW, Y, r); x.fill(); x.globalAlpha = 1; }
  let fill = s.color; if (s.grad) { fill = x.createLinearGradient(0, pad, 0, pad + lh * lines.length); s.grad.forEach((v, i) => fill.addColorStop(i / (s.grad.length - 1), v)); }
  let chars = 0, words = 0;
  lines.forEach((l, i) => {
    const X0 = left ? pad : right ? c.width - pad - width(l) : (c.width - width(l)) / 2 + gap / 2, Y = pad + lh * i + px * .88; let pieces = [[l, X0, fill]];
    if (shown) { pieces = []; let q = X0; for (const [j, wd] of l.split(' ').entries()) { const piece = (j ? ' ' : '') + wd, at = q; q += width(piece); if (shown.words != null) { if (shown.hl ? true : words < shown.words) pieces.push([piece, at, shown.hl && words === shown.words - 1 ? s.hl || '#ffdc54' : fill]); words++; } else { const n = Math.max(0, Math.min(piece.length, shown.chars - chars)); if (n) pieces.push([piece.slice(0, n), at, fill]); chars += piece.length; } } }
    for (const [str, X, f] of pieces) {
      const draw = fn => { if (!gap) return x[fn](str, X, Y); let q = X; for (const ch of str) { x[fn](ch, q, Y); q += x.measureText(ch).width + gap; } };
      if (s.glow) { x.shadowColor = s.glow; x.fillStyle = s.glow; for (const b of [.55, .28, .14]) { x.shadowBlur = px * b; draw('fillText'); } x.shadowColor = 'transparent'; }
      if (s.stroke) { x.strokeStyle = s.stroke; x.lineWidth = px * (s.sw || .15); x.lineJoin = 'round'; draw('strokeText'); }
      if (s.shadow) { x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = px * .14; x.shadowOffsetY = px * .03; } x.fillStyle = f; draw('fillText'); x.shadowColor = 'transparent'; x.shadowOffsetY = 0;
    }
  });
  return c;
}
function stickerImage(l) { const [c, x] = canvas2d(400, 400); if (l.emoji) { x.font = '300px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(l.emoji, 200, 215); } else STICKERS[l.sticker]?.[1](x, l.color); return c; }
const today = () => { const d = new Date(), z = v => String(v).padStart(2, '0'); return `'${z(d.getFullYear() % 100)} ${z(d.getMonth() + 1)} ${z(d.getDate())}`; };
/** Letras que necesita un proyecto. */
export function fontsOf(p) { const s = new Set(p.texts.map(t => styleOf(t).font)); if (p.fx?.some(f => f.kind === 'digicam')) s.add('vt'); if (p.layers?.some(l => l.sticker)) stickerFonts().forEach(k => s.add(k)); return [...s].filter(k => !fontReady(k)); }
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), MASKS = ['no', 'circulo', 'cuadro', 'linea', 'corazon', 'banda', 'estrella'], PASS = ['vig', 'grain', 'sharp', 'clar'];

export class Painter {
  constructor(canvas) {
    this.canvas = canvas; const gl = this.gl = canvas.getContext('webgl2', { alpha: false, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false }); if (!gl) throw new Error('Este navegador no puede dibujar video. Actualiza tu iPhone.');
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.progs = {}; this.tex = new Map(); this.boxes = new Map(); this.tables = new Map(); this.fbos = {}; this.images = new Map(); gl.enable(gl.BLEND); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.none = this.table(new Uint32Array([0, 1023, 1023 << 10, 1023 | 1023 << 10, 1023 << 20, 1023 | 1023 << 20, 1023 << 10 | 1023 << 20, 1073741823].map(v => (v | 3 << 30) >>> 0)), 2); this.use('clip');
    canvas.addEventListener?.('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
  }
  /** Los sombreadores se preparan la primera vez que hacen falta. */
  use(name) {
    const gl = this.gl; let p = this.progs[name];
    if (!p) {
      const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }, [v, f] = { clip: [VERT, CLIP], cut: [FULL, CUT], post: [FULL, POST] }[name], vs = make(gl.VERTEX_SHADER, v), fs = make(gl.FRAGMENT_SHADER, f);
      p = this.progs[name] = { id: gl.createProgram(), u: {} }; gl.attachShader(p.id, vs); gl.attachShader(p.id, fs); gl.bindAttribLocation(p.id, 0, 'p'); gl.linkProgram(p.id);
      if (!gl.getProgramParameter(p.id, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('No pude preparar los efectos: ' + (gl.getShaderInfoLog(vs) || gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(p.id)));
      for (let i = 0, n = gl.getProgramParameter(p.id, gl.ACTIVE_UNIFORMS); i < n; i++) { const u = gl.getActiveUniform(p.id, i); p.u[u.name] = [gl.getUniformLocation(p.id, u.name), u.type]; } gl.useProgram(p.id); this.now = p; this.set({ tex: 0, A: 0, B: 2, lut: 1 }, true);
    }
    if (this.now !== p) { gl.useProgram(p.id); this.now = p; } return p;
  }
  set(o) { const gl = this.gl; for (const k in o) { const u = this.now.u[k]; if (!u) continue; const v = o[k]; switch (u[1]) { case gl.FLOAT: gl.uniform1f(u[0], v); break; case gl.INT: case gl.SAMPLER_2D: case gl.SAMPLER_3D: gl.uniform1i(u[0], v); break; case gl.FLOAT_VEC2: gl.uniform2f(u[0], ...v); break; case gl.FLOAT_VEC3: gl.uniform3f(u[0], ...v); break; case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u[0], false, v); } } }
  table(data, n) {
    const gl = this.gl, id = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, id); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB10_A2, n, n, n, 0, gl.RGBA, gl.UNSIGNED_INT_2_10_10_10_REV, data); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    for (const k of ['TEXTURE_WRAP_S', 'TEXTURE_WRAP_T', 'TEXTURE_WRAP_R']) gl.texParameteri(gl.TEXTURE_3D, gl[k], gl.CLAMP_TO_EDGE); for (const k of ['TEXTURE_MIN_FILTER', 'TEXTURE_MAG_FILTER']) gl.texParameteri(gl.TEXTURE_3D, gl[k], gl.LINEAR); gl.activeTexture(gl.TEXTURE0); return id;
  }
  /** Deja lista la tabla de color de un clip y dice si hay que usarla. */
  colors(g) {
    const gl = this.gl; let id = this.none, on = 0;
    if (colored(g)) { const k = colorKey(g); id = this.tables.get(k); if (!id) { id = this.table(bake(g, luts), 33); if (this.tables.size > 23) { const [a, t] = this.tables.entries().next().value; gl.deleteTexture(t); this.tables.delete(a); } } else this.tables.delete(k); this.tables.set(k, id); on = 1; }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, id); gl.activeTexture(gl.TEXTURE0); return on;
  }
  texture(slot, src, key) {
    const gl = this.gl; let t = this.tex.get(slot); if (!t) { t = { id: gl.createTexture() }; this.tex.set(slot, t); gl.bindTexture(gl.TEXTURE_2D, t.id); this.smooth(); }
    gl.bindTexture(gl.TEXTURE_2D, t.id); if (t.key !== key || key == null) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); t.key = key; }
  }
  smooth() { const gl = this.gl; for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); }
  trim(keep) { for (const [k, t] of this.tex) if (!keep.has(k)) { this.gl.deleteTexture(t.id); this.tex.delete(k); this.images.delete(k); } }
  /** Lienzo intermedio del tamaño del video; sin nombre, la pantalla. */
  into(name, clear) {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height; if (!name) gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    else { let f = this.fbos[name]; if (!f || f.w !== W || f.h !== H) { if (f) { gl.deleteFramebuffer(f.id); gl.deleteTexture(f.t); } f = this.fbos[name] = { id: gl.createFramebuffer(), t: gl.createTexture(), w: W, h: H }; gl.bindTexture(gl.TEXTURE_2D, f.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.smooth(); gl.bindFramebuffer(gl.FRAMEBUFFER, f.id); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.t, 0); } gl.bindFramebuffer(gl.FRAMEBUFFER, f.id); }
    gl.viewport(0, 0, W, H); if (clear) { gl.clearColor(...clear, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  }
  blend(mode) { const gl = this.gl; mode === 'pantalla' ? gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR) : mode === 'multiplicar' ? gl.blendFunc(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA) : mode === 'sumar' ? gl.blendFunc(gl.ONE, gl.ONE) : gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
  quad(w, h, x, y, s, alpha, o = {}) {
    const gl = this.gl, r = o.rot || 0, c = Math.cos(r), n = Math.sin(r), sx = (o.sx ?? 1) * (o.flip ? -1 : 1); this.use('clip'); const a = o.adj || {}, raw = o.raw ? 1 : 0, m = MASKS.indexOf(o.mask?.kind || 'no'), k = o.key;
    this.set({ m: [w * s * sx * c, w * s * sx * n, 0, -h * s * n, h * s * c, 0, x, y, 1], res: [this.canvas.width, this.canvas.height], raw, alpha, edge: r || o.soft ? 1 : 0, mask: m, useLut: raw ? 0 : this.colors(o) });
    if (!raw) this.set({ vig: a.vig || 0, grain: a.grain || 0, sharp: a.sharp || 0, clar: a.clar || 0, flash: o.flash || 0, seed: o.seed || 0, px: [1 / w, 1 / h], key: k ? 1 : 0 }); if (!raw && k) this.set({ kcol: rgb(k.color), ktol: k.tol, ksoft: k.soft });
    if (m) this.set({ msize: o.mask.size, msoft: o.mask.soft, minv: o.mask.inv ? 1 : 0, mpos: [o.mask.x || 0, o.mask.y || 0], asp: w / h }); this.blend(o.blend); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); if (o.blend) this.blend();
  }
  post(src, dst, o) { const gl = this.gl; this.into(dst); this.use('post'); const useLut = o.grade ? this.colors(o.grade) : this.colors(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, typeof src === 'string' ? this.fbos[src].t : src); const a = o.grade?.adj || {}; this.set({ kind: fxId(o.kind), t: o.t || 0, l: o.l || 0, amt: o.amt ?? 1, res: [this.canvas.width, this.canvas.height], useLut, vig: a.vig || 0, grain: a.grain || 0, sharp: a.sharp || 0, clar: a.clar || 0 }); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.BLEND); }
  cut(a, b, dst, kind, k, t) { const gl = this.gl; this.into(dst); this.use('cut'); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, b); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a); this.set({ kind: cutId(kind), k, t, asp: this.canvas.width / this.canvas.height }); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.BLEND); }
  /** Fondo detrás de un clip que no llena la pantalla. */
  backdrop(q, f) {
    if (q.bg !== 'desenfoque') { if (q.bg && q.bg !== 'negro') { const c = rgb(q.bg); this.gl.clearColor(...c, 1); this.gl.clear(this.gl.COLOR_BUFFER_BIT); } return; }
    const slot = 'fondo' + q.id, w = f.canvas.width, h = f.canvas.height, k = 20 / Math.max(w, h); this.keep.add(slot); let c = this.images.get(slot); if (!c) this.images.set(slot, c = [canvas2d(4, 4), canvas2d(4, 4), canvas2d(4, 4)]);
    const sizes = [6, 1, 5], src = [f.canvas, c[0][0], c[1][0]]; sizes.forEach((z, i) => { const [v, x] = c[i]; v.width = Math.max(2, Math.round(w * k * z)); v.height = Math.max(2, Math.round(h * k * z)); x.imageSmoothingQuality = 'high'; x.drawImage(src[i], 0, 0, v.width, v.height); });
    this.texture(slot, c[2][0], f.key); const W = this.canvas.width, H = this.canvas.height; this.quad(w, h, W / 2, H / 2, Math.max(W / w, H / h) * 1.12, 1, { ...q, mask: null, key: null, adj: { ...q.adj, bri: (q.adj?.bri || 0) - .35 } });
  }
  /** Un clip de la pista principal, en el lienzo que esté activo. */
  clip(q, f, l, t) {
    if (!f) return; const W = this.canvas.width, H = this.canvas.height, D = Math.max(.01, len(q)), r = clamp(l / D, 0, 1), grow = Math.min(.14, .05 * D + .02), v = pose(q, l), ad = Math.min(q.adur || .5, D / 2), i = enter(q.ain, clamp(l / ad, 0, 1)), o = enter(q.aout, clamp((D - l) / ad, 0, 1)), m = loop(q.cmb, l);
    const z = q.fx === 'acercar' ? 1 + grow * r : q.fx === 'alejar' ? 1 + grow * (1 - r) : q.fx === 'golpe' ? 1 + .16 * Math.exp(-l * 9) : q.fx === 'sacudida' ? 1.04 : 1, sh = q.fx === 'sacudida' ? .012 * Math.exp(-l * 3) : 0, w = f.canvas.width, h = f.canvas.height, base = (q.fit ? Math.min : Math.max)(W / w, H / h);
    this.backdrop(q, f); this.keep.add(q.id); this.texture(q.id, f.canvas, f.key); const X = W * (.5 + v.x + i.x - o.x + m.x + sh * Math.sin(l * 71)), Y = H * (.5 + v.y + i.y + o.y + m.y + sh * Math.cos(l * 83)), Z = base * v.scale * z * i.z * o.z * m.z, R = v.rot + i.r - o.r + m.r;
    this.boxes.set(q.id, { x: X, y: Y, w: w * Z, h: h * Z, r: R, type: 'clip' });
    this.quad(w, h, X, Y, Z, v.op * i.a * o.a * m.a, { filter: q.filter, fmix: q.fmix, adj: q.adj, curves: q.curves, wheels: q.wheels, hsl: q.hsl, lut: q.lut, lmix: q.lmix, key: q.key, mask: q.mask, flip: q.flip, rot: R, sx: i.sx * o.sx, seed: Math.floor(t * 24) % 97, flash: q.fx === 'destello' ? .85 * Math.exp(-l * 11) : 0 });
  }
  overlay(slot, img, key, x, t, y0, base, o) {
    const W = this.canvas.width, H = this.canvas.height, l = t - x.start, ad = Math.min(x.adur || .35, x.dur * .4), v = pose(x, l), i = enter(o.ain, clamp(l / ad, 0, 1)), u = enter(o.aout, clamp((x.dur - l) / ad, 0, 1)), m = loop(o.cmb, l), X = W * (.5 + v.x + i.x - u.x + m.x), Y = H * (y0 + v.y + i.y + u.y + m.y), Z = base * v.scale * i.z * u.z * m.z, R = v.rot + i.r - u.r + m.r;
    this.keep.add(slot); this.texture(slot, img, key); this.boxes.set(x.id, { x: X, y: Y, w: img.width * base * v.scale, h: img.height * base * v.scale, r: v.rot, type: o.type }); this.quad(img.width, img.height, X, Y, Z, v.op * i.a * u.a * m.a, { ...o.look, raw: o.raw, rot: R, sx: i.sx * u.sx, soft: 1 });
  }
  /** Dibuja el proyecto en el segundo t. */
  async paint(p, t, readers) {
    const W = this.canvas.width, H = this.canvas.height, gl = this.gl, { at, total } = layout(p); t = clamp(t, 0, Math.max(0, total - 1e-4)); if (this.lost) return;
    let i = p.clips.findIndex((c, k) => t < at[k] + len(c)); if (i < 0) i = p.clips.length - 1;
    const keep = this.keep = new Set(), jobs = [], near = new Set(), still = q => p.assets[q.asset].kind === 'foto', src = (q, l) => still(q) ? 0 : clamp(q.s + seen(q.curve, l / Math.max(.01, len(q))) * q.d, 0, p.assets[q.asset].dur);
    const layers = (p.layers || []).filter(l => t >= l.start && t < l.start + l.dur), soon = (p.layers || []).filter(l => l.asset && t < l.start && l.start - t < 1); let k = 1, c;
    if (i >= 0) { c = p.clips[i]; const td = transitionAt(p, i); k = td && t < at[i] + td ? (t - at[i]) / td : 1; if (k < 1) jobs.push([p.clips[i - 1], at[i - 1]]); jobs.push([c, at[i]]); for (const [q] of jobs) near.add(q.id); if (p.clips[i + 1] && at[i] + len(c) - t < 1.2) near.add(p.clips[i + 1].id); }
    for (const l of [...layers, ...soon]) if (l.asset) near.add(l.id); readers.keep(near);
    const [got, over] = await Promise.all([Promise.all(jobs.map(([q, s]) => readers.get(q).frame(src(q, t - s)))), Promise.all(layers.map(l => l.asset ? readers.get(l).frame(still(l) ? 0 : clamp((l.s || 0) + (t - l.start) * (l.rate || 1), 0, p.assets[l.asset].dur)) : null))]);
    this.boxes = new Map(); const fx = (p.fx || []).filter(f => t >= f.start && t < f.start + f.dur), g = p.grade, tint = g && (colored(g) || PASS.some(k => g.adj?.[k])), passes = [...fx.map(f => ({ kind: f.kind, amt: f.amt, t, l: t - f.start })), ...(tint ? [{ grade: g, t }] : [])], first = passes.length ? 'C' : null, bg = i >= 0 ? [0, 0, 0] : [.05, .05, .06];
    if (k < 1) { this.into('A', bg); this.clip(jobs[0][0], got[0], t - jobs[0][1], t); this.into('B', bg); this.clip(c, got[1], t - at[i], t); this.cut(this.fbos.A.t, this.fbos.B.t, first, c.tr, k, t); } else { this.into(first, bg); if (c) this.clip(c, got.at(-1), t - at[i], t); }
    if (c) { const q = p.clips[i + 1]; if (q && near.has(q.id)) readers.get(q).frame(src(q, 0)).catch(() => {}); } for (const l of soon) readers.get(l).frame(l.s || 0).catch(() => {});
    layers.forEach((l, n) => {
      let img, key, raw = 1, base; if (l.asset) { const f = over[n]; if (!f) return; img = f.canvas; key = f.key; raw = 0; base = Math.min(W / img.width, H / img.height); } else { key = [l.sticker, l.emoji, l.color, fontReady('archivo'), fontReady('vt')].join('|'); if (this.tex.get(l.id)?.key !== key) this.images.set(l.id, stickerImage(l)); img = this.images.get(l.id); base = Math.min(W, H) * .4 / 400; }
      this.overlay(l.id, img, key, l, t, .5, base, { ain: l.ain, aout: l.aout, cmb: l.cmb, raw, type: 'capa', look: { ...l, x: 0, y: 0, rot: 0 } });
    });
    passes.forEach((o, n) => this.post(n ? 'PQ'[(n - 1) % 2] : 'C', n === passes.length - 1 ? null : 'PQ'[n % 2], o)); if (passes.length) this.into(null);
    if (fx.some(f => f.kind === 'digicam')) { const f = fx.find(f => f.kind === 'digicam'), text = f.date ?? today(), key = [text, W, fontReady('vt')].join('|'), slot = 'fecha'; if (text) { keep.add(slot); if (this.tex.get(slot)?.key !== key) this.images.set(slot, textImage({ text, tpl: 'retro', size: .72 }, W, H)); const img = this.images.get(slot); this.texture(slot, img, key); this.quad(img.width, img.height, W * .94 - img.width / 2 + H * .012, H * .93 - img.height / 2, 1, .95, { raw: 1 }); } }
    for (const x of p.texts) {
      const l = t - x.start; if (l < 0 || l >= x.dur || !x.text) continue; const s = styleOf(x), kind = x.ain || s.in, typed = kind === 'maquina', spoken = kind === 'palabra' || kind === 'karaoke', n = x.text.split(/\s+/).filter(Boolean).length; let shown = null;
      if (typed) shown = { chars: Math.ceil(clamp(l / Math.min(x.dur * .6, x.text.length * .06), 0, 1) * x.text.length) }; if (spoken) shown = { words: Math.min(n, 1 + Math.floor(l / (kind === 'karaoke' ? x.dur : Math.min(x.dur * .7, n * .35)) * n)), hl: kind === 'karaoke' };
      const key = [x.text, x.tpl, x.size, JSON.stringify(x.st || 0), W, H, fontReady(s.font), shown?.chars, shown?.words].join('|'), slot = 'texto' + x.id; if (this.tex.get(slot)?.key !== key) this.images.set(slot, textImage(x, W, H, shown));
      this.overlay(slot, this.images.get(slot), key, { ...x, y: 0, scale: 1, kf: x.kf?.map(q => ({ ...q, y: q.y - x.y })) }, t, x.y, 1, { ain: typed || spoken ? 'no' : kind, aout: x.aout || 'aparecer', cmb: x.cmb || s.loop, raw: 1, type: 'texto' });
    }
    this.trim(keep); gl.flush();
  }
}
/** Vistas previas de efectos y transiciones hechas con la imagen que está en pantalla. */
let demo; export function previews(canvas, kinds, type) {
  const h = 120, w = Math.max(60, Math.min(140, Math.round(h * canvas.width / canvas.height))); demo ||= new Painter(document.createElement('canvas')); if (demo.lost) demo = new Painter(document.createElement('canvas')); const c = demo.canvas, out = {}; c.width = w; c.height = h; const [a, x] = canvas2d(w, h); x.drawImage(canvas, 0, 0, w, h);
  demo.gl.pixelStorei(demo.gl.UNPACK_FLIP_Y_WEBGL, true); demo.texture('a', a); if (type === 'corte') { const [b, y] = canvas2d(w, h); y.translate(w, 0); y.scale(-1, 1); y.drawImage(a, 0, 0); y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'soft-light'; y.fillStyle = '#ff9db0'; y.fillRect(0, 0, w, h); demo.texture('b', b); } demo.gl.pixelStorei(demo.gl.UNPACK_FLIP_Y_WEBGL, false);
  for (const k of kinds) { if (type === 'corte') demo.cut(demo.tex.get('a').id, demo.tex.get('b').id, null, k, k === 'corte' ? .4 : k === 'blanco' ? .22 : k === 'negro' ? .3 : .46, 1.3); else demo.post(demo.tex.get('a').id, null, { kind: k, amt: Math.max(.65, EFFECTS[k][2]), t: 3.37, l: .04 }); out[k] = c.toDataURL('image/jpeg', .72); } return out;
}
/** Miniaturas de cada filtro sobre la imagen actual. */
export function filterPreviews(canvas) {
  const h = 84, w = Math.max(42, Math.min(100, Math.round(h * canvas.width / canvas.height))), [c, x] = canvas2d(w, h, true); x.drawImage(canvas, 0, 0, w, h); const src = x.getImageData(0, 0, w, h), out = {};
  for (const k in LOOKS) { const f = LOOKS[k][2], d = x.createImageData(w, h); for (let i = 0; i < src.data.length; i += 4) { const v = [src.data[i] / 255, src.data[i + 1] / 255, src.data[i + 2] / 255], q = f ? f(v) : v; d.data[i] = q[0] * 255; d.data[i + 1] = q[1] * 255; d.data[i + 2] = q[2] * 255; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); out[k] = c.toDataURL('image/jpeg', .72); } return out;
}
export function histogram(canvas) { const [c, x] = canvas2d(96, 96, true); x.drawImage(canvas, 0, 0, 96, 96); const d = x.getImageData(0, 0, 96, 96).data, h = [0, 1, 2].map(() => new Float32Array(64)); for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) h[k][d[i + k] >> 2]++; return h; }

// ── Reproductor ──────────────────────────────────────────────────────────
export class Player {
  constructor(canvas, onTime) { this.painter = new Painter(canvas); this.canvas = canvas; this.readers = new Readers(720); canvas.addEventListener('webglcontextrestored', () => { try { this.painter = new Painter(canvas); this.draw(); } catch (e) { console.warn(e); } }); this.onTime = onTime; this.t = 0; this.nodes = []; }
  load(p) { this.p = p; const miss = fontsOf(p); if (miss.length) Promise.all(miss.map(loadFont)).then(() => this.p === p && !this.playing && this.draw()); const [w, h] = ASPECTS[p.aspect], k = 640 / Math.min(w, h), W = Math.round(w * k / 2) * 2, H = Math.round(h * k / 2) * 2; if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; } if (this.playing) this.play(); else this.draw(); }
  /** Dibuja el instante actual; si llegan varios pedidos, solo atiende el último. */
  async draw() { this.want = true; if (this.drawing) return; this.drawing = true; try { while (this.want) { this.want = false; await this.painter.paint(this.p, this.t, this.readers); } this.onDraw?.(); } catch (e) { console.warn(e); } finally { this.drawing = false; } }
  /** Imagen original de un clip o capa, sin color ni efectos. */
  raw(id) { return this.readers.map.get(id)?.shown; }
  seek(t) { this.t = clamp(t, 0, layout(this.p).total); if (this.playing) this.play(); else this.draw(); }
  async play() {
    this.pause(); const ticket = this.ticket = {}, total = layout(this.p).total; if (total <= 0) return; if (this.t >= total - .05) this.t = 0; this.playing = true;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    const ctx = audioContext(); await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 400))]);
    const from = this.t; await this.painter.paint(this.p, from, this.readers).catch(() => {});
    const bus = ctx.createGain(); bus.connect(limiter(ctx, ctx.destination)); if (this.ticket !== ticket) return;
    const warm = ctx.state === 'running', t0 = warm ? ctx.currentTime + .08 : performance.now() / 1000, nodes = warm ? await schedule(this.p, ctx, bus, from, t0) : []; if (this.ticket !== ticket) { nodes.forEach(n => n.stop()); return; } this.nodes = nodes; this.bus = bus;
    // Si el iPhone tarda en despertar el sonido, se retoma con sonido apenas esté listo.
    if (!warm) ctx.resume().then(() => { if (this.ticket === ticket && ctx.state === 'running') this.play(); }).catch(() => {});
    const loop = async () => {
      if (this.ticket !== ticket) return; this.t = from + Math.max(0, (warm ? ctx.currentTime : performance.now() / 1000) - t0);
      if (this.t >= total) { this.pause(); this.t = total; this.onTime(this.t); return; } this.onTime(this.t); await this.painter.paint(this.p, this.t, this.readers).catch(e => console.warn(e)); requestAnimationFrame(loop);
    }; requestAnimationFrame(loop);
  }
  pause() { this.ticket = null; this.playing = false; for (const n of this.nodes) try { n.stop(); } catch {} this.nodes = []; this.bus?.disconnect(); this.bus = null; }
  toggle() { this.playing ? (this.pause(), this.onTime(this.t)) : this.play(); }
}

// ── Exportar ─────────────────────────────────────────────────────────────
export const bitrate = (w, h, fps, q) => Math.round(w * h * 30 * (fps / 30) ** .6 * [.07, .13, .2][q]);
export async function exportVideo(p, { short = 1080, fps = 30, quality = 1 }, onProgress, alive = () => true) {
  const [aw, ah] = ASPECTS[p.aspect], k = short / Math.min(aw, ah), w = Math.round(aw * k / 2) * 2, h = Math.round(ah * k / 2) * 2, total = layout(p).total, rate = bitrate(w, h, fps, quality), canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const codec = await MB.getFirstEncodableVideoCodec(['avc', 'hevc'], { width: w, height: h, bitrate: rate }); if (!codec) throw new Error('Este navegador no puede crear videos. Actualiza el iPhone a iOS 17 o más nuevo.');
  const painter = new Painter(canvas), readers = new Readers(short), target = new MB.BufferTarget(), out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target }), video = new MB.CanvasSource(canvas, { codec, bitrate: rate, keyFrameInterval: 2 });
  out.addVideoTrack(video, { frameRate: fps });
  const noisy = heard(p); await Promise.all(fontsOf(p).map(loadFont)); let audio = null, mixed = null, lock = null;
  if (noisy) {
    const ctx = new OfflineAudioContext(2, Math.ceil(total * 48000), 48000); await schedule(p, ctx, limiter(ctx, ctx.destination), 0, 0); mixed = await ctx.startRendering();
    if (!await MB.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 160000 })) (await import('./aac.mjs')).registerAacEncoder();
    audio = new MB.AudioBufferSource({ codec: 'aac', bitrate: 160000 }); out.addAudioTrack(audio);
  }
  try { lock = await navigator.wakeLock?.request('screen'); } catch {}
  try {
    await out.start(); if (audio) { await audio.add(mixed); audio.close(); }
    const n = Math.max(1, Math.round(total * fps));
    for (let i = 0; i < n; i++) { if (!alive()) { await out.cancel(); throw new DOMException('Cancelado', 'AbortError'); } await painter.paint(p, i / fps, readers); await video.add(i / fps, 1 / fps); if (i % 3 === 0) { onProgress(i / n); await new Promise(r => setTimeout(r)); } }
    video.close(); await out.finalize(); onProgress(1); return new Blob([target.buffer], { type: 'video/mp4' });
  } finally { readers.keep(new Set()); lock?.release?.(); painter.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
/** Dibujo de la onda de un sonido para la línea de tiempo. */
const waves = new Map(); export async function wave(id) {
  if (waves.has(id)) return waves.get(id); const b = await sound(id); if (!b) return null; const n = Math.max(20, Math.min(1600, Math.round(b.duration * 22))), d = b.getChannelData(0), [c, x] = canvas2d(n * 2, 40), step = d.length / n; let top = 0; const v = [];
  for (let i = 0; i < n; i++) { let m = 0; for (let j = i * step | 0, e = Math.min(d.length, (i + 1) * step | 0); j < e; j += 9) m = Math.max(m, Math.abs(d[j])); v.push(m); top = Math.max(top, m); }
  x.fillStyle = 'rgba(255,255,255,.5)'; v.forEach((m, i) => { const h = Math.max(1.5, m / (top || 1) * 36); x.fillRect(i * 2, 20 - h / 2, 1.3, h); }); const o = { url: c.toDataURL(), dur: b.duration }; waves.set(id, o); return o;
}
/** Foto en buena resolución del segundo t. */
export async function snapshot(p, t, short = 1080) {
  const [aw, ah] = ASPECTS[p.aspect], k = short / Math.min(aw, ah), c = document.createElement('canvas'); c.width = Math.round(aw * k); c.height = Math.round(ah * k); await Promise.all(fontsOf(p).map(loadFont)); const painter = new Painter(c), readers = new Readers(short);
  try { await painter.paint(p, t, readers); return await new Promise(r => c.toBlob(r, 'image/jpeg', .94)); } finally { readers.keep(new Set()); painter.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
// ── Reversa y cuadro congelado ───────────────────────────────────────────
/** Crea un video nuevo con el tramo al revés, sin sonido. */
export async function reverse(id, s, d, onProgress, alive = () => true) {
  const m = await open(id), w0 = m.track.displayWidth, h0 = m.track.displayHeight, k = Math.min(1, 1080 / Math.min(w0, h0)), w = Math.round(w0 * k / 2) * 2, h = Math.round(h0 * k / 2) * 2, fps = 30, n = Math.max(2, Math.round(d * fps)), rate = bitrate(w, h, fps, 2), codec = await MB.getFirstEncodableVideoCodec(['avc', 'hevc'], { width: w, height: h, bitrate: rate }); if (!codec) throw new Error('Este navegador no puede crear videos.');
  const [c, x] = canvas2d(w, h), target = new MB.BufferTarget(), out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target }), video = new MB.CanvasSource(c, { codec, bitrate: rate, keyFrameInterval: 1 }), reader = new Reader(id, 1080), pool = Array.from({ length: 12 }, () => canvas2d(w, h)); out.addVideoTrack(video, { frameRate: fps }); await out.start();
  try { for (let a = 0; a < n;) { const size = Math.min(12, n - a), from = n - a - size; for (let i = 0; i < size; i++) { const f = await reader.frame(Math.min(s + d - .001, s + (from + i) / fps)); if (f) pool[i][1].drawImage(f.canvas, 0, 0, w, h); } for (let i = size - 1; i >= 0; i--, a++) { x.drawImage(pool[i][0], 0, 0); await video.add(a / fps, 1 / fps); } onProgress?.(a / n); if (!alive()) { await out.cancel(); throw new DOMException('Cancelado', 'AbortError'); } await new Promise(r => setTimeout(r)); } video.close(); await out.finalize(); } finally { reader.close(); }
  return new File([target.buffer], 'Reversa.mp4', { type: 'video/mp4' });
}
export async function freeze(id, t) { const r = new Reader(id, 1440); try { const f = await r.frame(t); return new File([await new Promise(k => f.canvas.toBlob(k, 'image/jpeg', .94))], 'Cuadro.jpg', { type: 'image/jpeg' }); } finally { r.close(); } }

/** Un cuadro del proyecto para la portada. */
export function cover(canvas) { const [c, x] = canvas2d(Math.round(240 * canvas.width / canvas.height), 240); x.drawImage(canvas, 0, 0, c.width, 240); return c.toDataURL('image/jpeg', .7); }

// ── Guardado en el teléfono ──────────────────────────────────────────────
const db = () => new Promise((ok, no) => { const r = indexedDB.open('ai-video-studio', 1); r.onupgradeneeded = () => { r.result.createObjectStore('proyectos', { keyPath: 'id' }); r.result.createObjectStore('archivos'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function tx(store, mode, f) { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } }
export const store = {
  list: () => tx('proyectos', 'readonly', s => s.getAll()).then(l => l.sort((a, b) => b.updated - a.updated)), save: p => tx('proyectos', 'readwrite', s => s.put(p)), remove: id => tx('proyectos', 'readwrite', s => s.delete(id)),
  putFile: (id, f) => tx('archivos', 'readwrite', s => s.put(f, id)), getFile: id => tx('archivos', 'readonly', s => s.get(id)), dropFile: id => tx('archivos', 'readwrite', s => s.delete(id)),
};
export { styleOf };
const stk = {}; export function stickerPreview(k) { if (stk[k] && stk[k].f === fontReady('archivo')) return stk[k].u; loadFont('archivo'); loadFont('vt'); const c = stickerImage({ sticker: k }); stk[k] = { u: c.toDataURL(), f: fontReady('archivo') }; return stk[k].u; }
/** Deja oír un sonido suelto. */
export async function preview(id) { const s = await sound(id); if (!s) return; const c = audioContext(); await c.resume(); const n = c.createBufferSource(); n.buffer = s; n.connect(c.destination); n.start(); }
/** Portada viva del inicio: una escena propia que pasa por varios efectos. */
export function hero(canvas, label) {
  const [s, x] = canvas2d(960, 600), shots = [[0, 200], [212, 128], [352, 128], [492, 200], [704, 90]], scene = (i, w, h) => { const g = x.createLinearGradient(0, -h / 2, 0, h / 2), sky = [['#2b1b52', '#e8738f', '#ffd19a'], ['#123a56', '#5fb3b5', '#f4e6b8'], ['#46204f', '#c85b8e', '#ffb58a'], ['#1c2350', '#7b6fd0', '#ffc6d8'], ['#3b1740', '#f07f5e', '#ffe08f']][i]; sky.forEach((c, k) => g.addColorStop(k / 2, c)); x.fillStyle = g; x.fillRect(-20, -h / 2 - 10, w + 40, h + 20); };
  const top = a => 262 * (1 - a / 900); x.fillStyle = '#1a1122'; x.fillRect(0, 0, 960, 600); x.translate(92, 300);
  shots.forEach(([a, w], i) => { const h0 = top(a), h1 = top(a + w), r = new Path2D(`M${a + 8} ${-h0 + 6}L${a + w - 8} ${-h1 + 3}Q${a + w} ${-h1} ${a + w} ${-h1 + 9}V${h1 - 9}Q${a + w} ${h1} ${a + w - 8} ${h1 - 3}L${a + 8} ${h0 - 6}Q${a} ${h0 - 8} ${a} ${h0 - 18}V${-h0 + 18}Q${a} ${-h0 + 8} ${a + 8} ${-h0 + 6}z`); x.save(); x.clip(r); x.translate(a, 0); scene(i, w, h0 * 2); x.fillStyle = '#fff6dccc'; x.beginPath(); x.arc(w * [.62, .3, .5, .55, .4][i], [-40, -66, 10, -80, 0][i], [46, 26, 34, 30, 20][i], 0, 7); x.fill(); for (let k = 0; k < 3; k++) { x.fillStyle = ['#0002', '#0003', '#170c2455'][k]; x.beginPath(); x.moveTo(-10, 300); for (let q = -10; q <= w + 10; q += 6) x.lineTo(q, 50 + k * 42 + Math.sin(q / (38 + k * 9) + i * 2 + k) * (24 - k * 5)); x.lineTo(w + 10, 300); x.fill(); } x.restore(); });
  let P; try { P = new Painter(canvas); } catch { return () => {}; } canvas.width = 720; canvas.height = 450; P.gl.pixelStorei(P.gl.UNPACK_FLIP_Y_WEBGL, true); P.texture('s', s, 1); const list = ['brillo', 'vhs', 'fuga', 'caleido', 'destellos', 'glitch', 'bokeh', 'super8', 'prisma', 'comic', 'confeti'], calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let on = true, last = -1, t0 = performance.now(), prev = 0;
  const tick = n => { if (!on || !canvas.isConnected) { P.gl.getExtension('WEBGL_lose_context')?.loseContext(); return; } if (!calm) requestAnimationFrame(tick); if (n - prev < 38 || P.lost) return; prev = n; const t = Math.max(0, n - t0) / 1000, i = Math.floor(t / 2.6) % list.length, k = list[i], l = t % 2.6; if (i !== last) { last = i; label.textContent = EFFECTS[k][0]; } P.post(P.tex.get('s').id, null, { kind: k, amt: EFFECTS[k][2] * Math.min(1, l * 3, (2.6 - l) * 3), t, l }); }; requestAnimationFrame(tick); return () => { on = false; };
}
