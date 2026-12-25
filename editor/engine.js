// Lee, dibuja, reproduce y exporta video dentro del navegador. Nada sale del teléfono.
import * as MB from './mediabunny.min.mjs';
import { ASPECTS, clamp, features, layout, len, transitionAt, findBeats } from './brain.js';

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
/** Programa todo el sonido del proyecto desde el segundo `from`. */
async function schedule(p, ctx, dest, from, when) {
  const { at, total } = layout(p), nodes = [];
  const play = (buffer, start, offset, dur, rate, vol, fade) => {
    const skip = Math.max(0, from - start); if (dur - skip <= .01 || vol <= 0) return;
    const n = ctx.createBufferSource(), g = ctx.createGain(), t = when + Math.max(0, start - from), stop = t + dur - skip;
    n.buffer = buffer; n.playbackRate.value = rate; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012);
    g.gain.setValueAtTime(vol, Math.max(t + .013, stop - fade)); g.gain.linearRampToValueAtTime(0, stop);
    n.connect(g).connect(dest); n.start(t, offset + skip * rate, (dur - skip) * rate); nodes.push(n);
  };
  for (const [i, c] of p.clips.entries()) if (p.assets[c.asset].sound && c.vol > 0) { const s = await sound(c.asset); if (s) play(s, at[i], c.s, Math.min(len(c), Math.max(0, s.duration - c.s) / c.rate), c.rate, c.vol, .012); }
  if (p.music) { const s = await sound(p.music.asset); if (s) play(s, 0, 0, Math.min(s.duration, total), 1, p.music.vol, 1); }
  return nodes;
}

// ── Cuadros ──────────────────────────────────────────────────────────────
/** Entrega el cuadro de un clip en cualquier instante, avanzando sin volver a empezar cuando puede. */
class Reader {
  constructor(id, limit) { this.id = id; this.limit = limit; this.cur = null; this.next = null; this.it = null; this.busy = Promise.resolve(); }
  frame(t) { return this.busy = this.busy.catch(() => {}).then(() => this.#frame(t)); }
  async #frame(t) {
    if (this.dead) return null;
    const m = await open(this.id); if (m.photo) return { canvas: m.photo, key: 'foto' };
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
    return { canvas: this.canvas, key: this.drawn };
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
const VERT = `#version 300 es
in vec2 p;uniform mat3 m;uniform vec2 res;out vec2 uv;out vec2 at;void main(){uv=p;vec2 q=(m*vec3(p-.5,1.)).xy;at=q/res;gl_Position=vec4(q.x/res.x*2.-1.,1.-q.y/res.y*2.,0,1);}`;
const FRAG = `#version 300 es
precision highp float;in vec2 uv;in vec2 at;out vec4 o;uniform sampler2D tex;uniform int filt;uniform float expo,con,sat,temp,bri,vig,flash,alpha,seed;uniform int raw;
float L(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}vec3 S(vec3 c,float s){return mix(vec3(L(c)),c,s);}
vec3 C(vec3 v,float a){vec3 x=clamp(v,0.,1.);vec3 s=x*x*(3.-2.*x);return a>=0.?x+(s-x)*a*1.9:.5+(x-.5)*(1.+a*.7);}
float R(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 look(vec3 c){float l=clamp(L(c),0.,1.);
if(filt==1)return S(C(c+vec3(.055*l-.03*(1.-l),.012*l+.004*(1.-l),-.05*l+.045*(1.-l)),.22),.92);
if(filt==2)return C(pow(max(S(c+vec3(.04*l,.012*l,-.045*l),.68),0.),vec3(1.16)),.26);
if(filt==3)return S(c*vec3(1.08,1.01,.87),1.06);if(filt==4)return S(c*vec3(.91,1.,1.09),.96);
if(filt==5){vec3 f=.07+S(c,.72)*.87;return f*vec3(1.05,.99,.86)+vec3(.012,0.,.02);}
if(filt==6)return S(C(1.-pow(1.-clamp(c*vec3(1.03,1.015,1.04),0.,1.),vec3(1.18)),.3),1.14);
if(filt==7)return C(vec3(dot(c,vec3(.32,.56,.12))),.18);if(filt==8)return C(S(c,1.38),.1);if(filt==9)return .075+S(c,.86)*.86;return c;}
void main(){vec4 t=texture(tex,uv);if(raw==1){o=t*alpha;return;}vec3 c=t.rgb;
if(expo!=0.)c=1.-pow(1.-min(c,1.),vec3(pow(2.,expo*1.6)));c*=vec3(1.+.22*temp,1.,1.-.26*temp);c+=bri*.3;c=C(c,con);c=S(c,1.+sat);c=look(c);
float d=distance(at,vec2(.5));c*=1.-clamp(vig+(filt==2?.35:0.),0.,1.)*.9*smoothstep(.3,.78,d);
if(filt==5||filt==6)c+=(R(floor(at*vec2(540.,960.))+seed)-.5)*(filt==6?.07:.05);
c=mix(clamp(c,0.,1.),vec3(1.),flash);o=vec4(c*alpha,alpha);}`;
const FILTER_ID = { original: 0, cine: 1, lujo: 2, calido: 3, frio: 4, vintage: 5, digital: 6, mono: 7, vibrante: 8, mate: 9 };
export const TEXTS = {
  limpio: ['Limpio', { font: '700 $ "Helvetica Neue",Helvetica,Arial,sans-serif', size: .09, color: '#fff', shadow: 1, in: 'aparecer' }],
  impacto: ['Impacto', { font: '900 $ "Avenir Next Condensed","Arial Narrow",Impact,sans-serif', size: .13, color: '#fff', shadow: 1, upper: 1, in: 'pop' }],
  contorno: ['Contorno', { font: '900 $ "Avenir Next","Helvetica Neue",Arial,sans-serif', size: .088, color: '#fff', stroke: '#000', in: 'subir' }],
  resaltado: ['Resaltado', { font: '800 $ "Avenir Next","Helvetica Neue",Arial,sans-serif', size: .07, color: '#000', box: '#ffdc33', in: 'pop' }],
  lujo: ['Lujo', { font: '400 $ Didot,"Bodoni 72","Playfair Display",Georgia,serif', size: .08, color: '#fff', upper: 1, space: .12, in: 'aparecer' }],
  retro: ['Retro digital', { font: '700 $ Menlo,"Courier New",monospace', size: .062, color: '#ff8c26', shadow: 1, in: 'aparecer' }],
};
function textImage(t, W, H) {
  const s = (TEXTS[t.tpl] || TEXTS.limpio)[1], px = s.size * (t.size || 1) * Math.min(W, H), str = s.upper ? t.text.toUpperCase() : t.text, [c, x] = canvas2d(4, 4), gap = (s.space || 0) * px;
  const set = () => { x.font = s.font.replace('$', px + 'px'); x.textBaseline = 'alphabetic'; }; set();
  const width = v => x.measureText(v).width + gap * v.length, lines = [];
  for (const par of str.split('\n')) { let line = ''; for (const w of par.split(' ')) { const n = line ? line + ' ' + w : w; if (line && width(n) > W * .86) { lines.push(line); line = w; } else line = n; } lines.push(line); }
  const lh = px * 1.12, pad = px * .5, w = Math.max(...lines.map(width)); c.width = Math.ceil(w + pad * 2); c.height = Math.ceil(lh * lines.length + pad * 2); set();
  if (s.box) { x.fillStyle = s.box; x.beginPath(); const r = px * .16, X = pad - px * .28, Y = pad - px * .06, BW = w + px * .56, BH = lh * lines.length + px * .12; x.moveTo(X + r, Y); x.arcTo(X + BW, Y, X + BW, Y + BH, r); x.arcTo(X + BW, Y + BH, X, Y + BH, r); x.arcTo(X, Y + BH, X, Y, r); x.arcTo(X, Y, X + BW, Y, r); x.fill(); }
  lines.forEach((l, i) => {
    let X = (c.width - width(l)) / 2 + gap / 2; const Y = pad + lh * i + px * .88;
    const draw = f => { if (!gap) return x[f](l, X, Y); let q = X; for (const ch of l) { x[f](ch, q, Y); q += x.measureText(ch).width + gap; } };
    if (s.stroke) { x.strokeStyle = s.stroke; x.lineWidth = px * .14; x.lineJoin = 'round'; draw('strokeText'); }
    if (s.shadow) { x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = px * .14; x.shadowOffsetY = px * .03; } x.fillStyle = s.color; draw('fillText'); x.shadowColor = 'transparent';
  });
  return c;
}
export class Painter {
  constructor(canvas) {
    this.canvas = canvas; const gl = this.gl = canvas.getContext('webgl2', { alpha: false, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: true }); if (!gl) throw new Error('Este navegador no puede dibujar video. Actualiza tu iPhone.');
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = this.prog = gl.createProgram(); gl.attachShader(p, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.u = {}; for (const n of ['m', 'res', 'filt', 'expo', 'con', 'sat', 'temp', 'bri', 'vig', 'flash', 'alpha', 'seed', 'raw']) this.u[n] = gl.getUniformLocation(p, n);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); this.tex = new Map(); this.solid = document.createElement('canvas'); this.solid.width = this.solid.height = 2;
  }
  texture(slot, src, key) {
    const gl = this.gl; let t = this.tex.get(slot); if (!t) { t = { id: gl.createTexture() }; this.tex.set(slot, t); gl.bindTexture(gl.TEXTURE_2D, t.id); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); }
    gl.bindTexture(gl.TEXTURE_2D, t.id); if (t.key !== key || key == null) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); t.key = key; }
  }
  trim(keep) { for (const [k, t] of this.tex) if (!keep.has(k)) { this.gl.deleteTexture(t.id); this.tex.delete(k); } }
  quad(w, h, x, y, s, alpha, o = {}) {
    const gl = this.gl, u = this.u; gl.uniformMatrix3fv(u.m, false, [w * s, 0, 0, 0, h * s, 0, x, y, 1]); gl.uniform2f(u.res, this.canvas.width, this.canvas.height); gl.uniform1i(u.raw, o.raw ? 1 : 0); gl.uniform1f(u.alpha, alpha);
    if (!o.raw) { const a = o.adj || {}; gl.uniform1i(u.filt, FILTER_ID[o.filter] || 0); for (const [n, v] of [['expo', a.exp], ['con', a.con], ['sat', a.sat], ['temp', a.temp], ['bri', a.bri], ['vig', a.vig], ['flash', o.flash], ['seed', o.seed]]) gl.uniform1f(u[n], v || 0); }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  veil(color, a) { const x = this.solid.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 2, 2); this.texture('velo' + color, this.solid, 1); this.quad(this.canvas.width, this.canvas.height, this.canvas.width / 2, this.canvas.height / 2, 1, a, { raw: 1 }); }
  /** Dibuja el proyecto en el segundo t. */
  async paint(p, t, readers) {
    const [AW, AH] = ASPECTS[p.aspect], W = this.canvas.width, H = this.canvas.height, gl = this.gl, { at, total } = layout(p); t = clamp(t, 0, Math.max(0, total - 1e-4));
    let i = p.clips.findIndex((c, k) => t < at[k] + len(c)); if (i < 0) i = p.clips.length - 1;
    const keep = new Set(['velo#fff', 'velo#000']), jobs = [], near = new Set();
    if (i >= 0) {
      const c = p.clips[i], td = transitionAt(p, i), k = td && t < at[i] + td ? (t - at[i]) / td : 1;
      if (k < 1) jobs.push([p.clips[i - 1], at[i - 1]]); jobs.push([c, at[i]]);
      for (const [q] of jobs) near.add(q.id); if (p.clips[i + 1] && at[i] + len(c) - t < 1.2) near.add(p.clips[i + 1].id);
      readers.keep(near);
      const got = await Promise.all(jobs.map(([q, s]) => readers.get(q).frame(p.assets[q.asset].kind === 'foto' ? 0 : clamp(q.s + (t - s) * q.rate, 0, p.assets[q.asset].dur))));
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      const e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, one = (n, o) => {
        const [q, s] = jobs[n], f = got[n]; if (!f) return; const l = t - s, D = Math.max(.01, len(q)), r = clamp(l / D, 0, 1), grow = Math.min(.14, .05 * D + .02);
        const z = q.fx === 'acercar' ? 1 + grow * r : q.fx === 'alejar' ? 1 + grow * (1 - r) : q.fx === 'golpe' ? 1 + .16 * Math.exp(-l * 9) : q.fx === 'sacudida' ? 1.04 : 1, sh = q.fx === 'sacudida' ? .012 * Math.exp(-l * 3) : 0;
        const w = f.canvas.width, h = f.canvas.height, base = (q.fit ? Math.min : Math.max)(W / w, H / h); keep.add(q.id); this.texture(q.id, f.canvas, f.key);
        this.quad(w, h, W * (.5 + q.x + sh * Math.sin(l * 71) + (o.x || 0)), H * (.5 + q.y + sh * Math.cos(l * 83) + (o.y || 0)), base * q.scale * z * (o.z || 1), o.a ?? 1, { filter: q.filter, adj: q.adj, seed: Math.floor(t * 24) % 97, flash: q.fx === 'destello' ? .85 * Math.exp(-l * 11) : 0 });
      };
      if (k >= 1) one(jobs.length - 1, {}); else switch (c.tr) {
        case 'disolver': one(0, {}); one(1, { a: k }); break;
        case 'negro': one(k < .5 ? 0 : 1, {}); this.veil('#000', k < .5 ? k * 2 : 2 - k * 2); break;
        case 'blanco': one(k < .35 ? 0 : 1, {}); this.veil('#fff', k < .35 ? k / .35 : (1 - k) / .65); break;
        case 'deslizar': one(0, { x: -e }); one(1, { x: 1 - e }); break;
        case 'subir': one(0, { y: -e }); one(1, { y: 1 - e }); break;
        case 'zoom': one(0, { z: 1 + e * .9 }); one(1, { z: 1.35 - .35 * e, a: clamp((k - .3) / .4, 0, 1) }); break;
        case 'barrido': one(0, {}); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, W * e, H); one(1, {}); gl.disable(gl.SCISSOR_TEST); break;
        default: one(1, {});
      }
      const q = p.clips[i + 1]; if (q && near.has(q.id)) readers.get(q).frame(p.assets[q.asset].kind === 'foto' ? 0 : q.s).catch(() => {});
    } else { gl.viewport(0, 0, W, H); gl.clearColor(.05, .055, .07, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    for (const x of p.texts) {
      const l = t - x.start; if (l < 0 || l >= x.dur || !x.text) continue; const s = (TEXTS[x.tpl] || TEXTS.limpio)[1], d = Math.min(.35, x.dur * .35), a = clamp(l / d, 0, 1), b = clamp((x.dur - l) / d, 0, 1), ea = 1 - (1 - a) ** 3;
      const key = [x.text, x.tpl, x.size, W, H].join('|'), slot = 'texto' + x.id; keep.add(slot); this.images ||= new Map(); if (this.tex.get(slot)?.key !== key) this.images.set(slot, textImage(x, W, H)); const img = this.images.get(slot); this.texture(slot, img, key);
      this.quad(img.width, img.height, W * (.5 + (x.x || 0)), H * (x.y + (s.in === 'subir' ? .05 * (1 - ea) : 0)), s.in === 'pop' && a < 1 ? 1 - .35 * (1 - a) ** 2 * Math.cos(a * 9) : 1, (s.in === 'pop' ? Math.min(1, a * 4) : ea) * (1 - (1 - b) ** 3), { raw: 1 });
    }
    this.trim(keep); gl.flush();
  }
}

// ── Reproductor ──────────────────────────────────────────────────────────
export class Player {
  constructor(canvas, onTime) { this.painter = new Painter(canvas); this.canvas = canvas; this.readers = new Readers(720); this.onTime = onTime; this.t = 0; this.nodes = []; }
  load(p) { this.p = p; const [w, h] = ASPECTS[p.aspect], k = 640 / Math.min(w, h), W = Math.round(w * k / 2) * 2, H = Math.round(h * k / 2) * 2; if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; } if (this.playing) this.play(); else this.draw(); }
  /** Dibuja el instante actual; si llegan varios pedidos, solo atiende el último. */
  async draw() { this.want = true; if (this.drawing) return; this.drawing = true; try { while (this.want) { this.want = false; await this.painter.paint(this.p, this.t, this.readers); } } catch (e) { console.warn(e); } finally { this.drawing = false; } }
  seek(t) { this.t = clamp(t, 0, layout(this.p).total); if (this.playing) this.play(); else this.draw(); }
  async play() {
    this.pause(); const ticket = this.ticket = {}, total = layout(this.p).total; if (total <= 0) return; if (this.t >= total - .05) this.t = 0; this.playing = true;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    const ctx = audioContext(); await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 400))]);
    const from = this.t; await this.painter.paint(this.p, from, this.readers).catch(() => {});
    const bus = ctx.createGain(); bus.connect(ctx.destination); if (this.ticket !== ticket) return;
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
  const noisy = p.music || p.clips.some(c => c.vol > 0 && p.assets[c.asset].sound); let audio = null, mixed = null, lock = null;
  if (noisy) {
    const ctx = new OfflineAudioContext(2, Math.ceil(total * 48000), 48000); await schedule(p, ctx, ctx.destination, 0, 0); mixed = await ctx.startRendering();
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
/** Un cuadro del proyecto para la portada. */
export function cover(canvas) { const [c, x] = canvas2d(Math.round(240 * canvas.width / canvas.height), 240); x.drawImage(canvas, 0, 0, c.width, 240); return c.toDataURL('image/jpeg', .7); }

// ── Guardado en el teléfono ──────────────────────────────────────────────
const db = () => new Promise((ok, no) => { const r = indexedDB.open('ai-video-studio', 1); r.onupgradeneeded = () => { r.result.createObjectStore('proyectos', { keyPath: 'id' }); r.result.createObjectStore('archivos'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function tx(store, mode, f) { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } }
export const store = {
  list: () => tx('proyectos', 'readonly', s => s.getAll()).then(l => l.sort((a, b) => b.updated - a.updated)), save: p => tx('proyectos', 'readwrite', s => s.put(p)), remove: id => tx('proyectos', 'readwrite', s => s.delete(id)),
  putFile: (id, f) => tx('archivos', 'readwrite', s => s.put(f, id)), getFile: id => tx('archivos', 'readonly', s => s.get(id)), dropFile: id => tx('archivos', 'readwrite', s => s.delete(id)),
};
