// Pantallas y toques. La edición vive en `S.p`; cada cambio guarda un paso para deshacer.
import * as B from './brain.js';
import * as E from './engine.js';
const $ = s => document.querySelector(s), app = $('#app'), over = $('#over'), clamp = B.clamp;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const PATHS = { atras: 'M14 5l-7 7 7 7', des: 'M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-3', reh: 'M16 5l4 4-4 4M20 9H10a5 5 0 000 10h3', mas: 'M12 5v14M5 12h14', texto: 'M5 7V5h14v2M12 5v14M9 19h6', musica: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zM19 16a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z', estilo: 'M4 20L15 9M13 4v3M19 10h-3M18 5l-1.5 1.5M8 5l1 1', asis: 'M4 5h16v11H10l-4 4v-4H4z', formato: 'M7 3h10v18H7z', cortar: 'M7 8.5L19 18M7 15.5L19 6M7.5 6.5a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zM7.5 17.5a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z', filtro: 'M15 9a5 5 0 11-10 0 5 5 0 0110 0zM19 15a5 5 0 11-10 0 5 5 0 0110 0z', color: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', cuadro: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', vel: 'M4 17a8 8 0 1116 0M12 17l4-6', fx: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2', trans: 'M4 5h7v14H4zM13 5h7v14h-7zM8 12h8', vol: 'M4 10v4h4l5 4V6L8 10zM17 9a4 4 0 010 6', izq: 'M11 6l-6 6 6 6M5 12h14', der: 'M13 6l6 6-6 6M19 12H5', dup: 'M8 8h12v12H8zM4 16V4h12', borrar: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', editar: 'M4 20h4L19 9l-4-4L4 16z' };
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[n]}"/></svg>`, PLAY = '<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4l14 8-14 8z"/></svg>', PAUSE = '<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor(t * 10 % 10)}`;
const S = { screen: 'home', list: [], thumbs: new Map(), pps: 56 };
let player, toastTimer;
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 4200); }
const fail = e => { if (e?.name !== 'AbortError') { console.warn(e); toast(e?.message || 'Algo no salió bien. Intenta de nuevo.'); } };
function pick(accept, many) { return new Promise(ok => { const i = $('#pick'); i.value = ''; i.accept = accept; i.multiple = !!many; i.onchange = () => ok([...i.files]); i.click(); }); }
const VISUAL = 'video/*,image/*', SOUND = 'audio/*,video/*,.mp3,.m4a,.wav';
let canStore = true;
async function addFile(p, file, role) {
  const id = B.uid(); E.files.set(id, file);
  try { const a = await E.inspect(id, role === 'musica'); a.role = role; p.assets[id] = a; } catch (e) { E.forget(id); throw e; }
  // Se copia a la memoria del navegador para poder volver al proyecto otro día.
  if (canStore) E.store.putFile(id, file).catch(() => { if (canStore) toast('No hay espacio para guardar los videos. Exporta antes de cerrar.'); canStore = false; });
  return id;
}
async function study(p, id, on, alive) {
  const a = p.assets[id]; if (a.study || a.kind === 'audio') return; const { frames, thumbs } = await E.scan(id, on, alive);
  a.study = B.studyClip(frames, a.kind === 'foto' ? .5 : a.dur); if (a.kind === 'foto') a.study.moments[0].s = .6; a.thumbs = thumbs; return frames;
}

// ── Inicio ───────────────────────────────────────────────────────────────
const MARK = `<svg class="mark" viewBox="0 0 360 190" role="img" aria-label="Tomas de un video que forman un botón de reproducir">${[[112, 34, '#f6a92a'], [152, 20, '#5b7fb5'], [178, 20, '#5b7fb5'], [204, 34, '#5b7fb5'], [244, 15, '#5b7fb5']].map(([x, w, c]) => { const h = v => 62 * (1 - (v - 112) / 172), a = h(x), b = h(x + w); return `<path d="M${x} ${95 - a}L${x + w} ${95 - b}V${95 + b}L${x} ${95 + a}z" fill="${c}" stroke="${c}" stroke-width="5" stroke-linejoin="round"/>`; }).join('')}</svg>`;
async function home() {
  S.screen = 'home'; player?.pause(); over.hidden = true; try { S.list = await E.store.list(); } catch { S.list = []; canStore = false; }
  app.innerHTML = `<div class="page"><h1>AI Video Studio</h1>${MARK}<div class="row"><button class="go" data-a="nuevo">Crear con IA</button><button class="btn" style="min-height:50px" data-a="vacio">Proyecto vacío</button></div>
  <section><h2>Tus proyectos</h2>${S.list.length ? `<div class="grid" style="margin-top:10px">${S.list.map(p => `<div class="proj"><button data-a="abrir" data-v="${esc(p.id)}">${p.cover ? `<img alt="" src="${esc(p.cover)}">` : '<div class="none"></div>'}<b>${esc(p.name)}</b><span class="soft small">${clock(B.layout(p).total)}</span></button><button class="x" data-a="borrarProyecto" data-v="${esc(p.id)}" aria-label="Borrar ${esc(p.name)}"><i>×</i></button></div>`).join('')}</div>` : '<p class="soft">Aquí van a aparecer tus videos.</p>'}</section>
  <p class="soft small">Los videos se procesan en tu celular y no se suben a ninguna parte. Los proyectos quedan en este navegador: exporta los que quieras conservar.</p></div>`;
}
async function openProject(p) {
  for (const id of Object.keys(p.assets)) if (!E.files.has(id)) { const f = await E.store.getFile(id).catch(() => null); if (f) E.files.set(id, f); else if (p.clips.some(c => c.asset === id) || p.music?.asset === id) throw new Error('El iPhone borró los archivos de este proyecto. Toca crear uno nuevo.'); }
  S.p = p; S.hist = [JSON.stringify(slim(p))]; S.pos = 0; S.sel = null; S.panel = null; S.chat = []; editor();
}
// El historial guarda la edición, no los análisis, que nunca cambian.
const slim = p => ({ name: p.name, aspect: p.aspect, clips: p.clips, texts: p.texts, music: p.music });

// ── Crear con IA ─────────────────────────────────────────────────────────
function wizard() { S.screen = 'crear'; S.w = { step: 1, p: B.newProject('Mi video'), texts: '', choice: 'dinamico', secs: 15, refId: null, variant: 'fiel' }; drawWizard(); }
function head(n, t) { return `<div class="row" style="justify-content:space-between"><button class="btn" data-a="salir">Salir</button><b style="color:var(--hot)">Paso ${n} de 4: ${t}</b></div>`; }
function drawWizard() {
  const w = S.w, p = w.p, mine = Object.entries(p.assets).filter(([, a]) => a.role === 'propio'), ref = w.refId && p.assets[w.refId], mus = p.music && p.assets[p.music.asset]; let h = '';
  if (w.step === 1) h = head(1, 'Material') + `<section><h2>Tus videos y fotos</h2><p class="soft">Con 4 o más tomas distintas queda mejor.</p><div class="row" style="margin-top:12px"><button class="btn" data-a="misClips">Agregar videos o fotos</button>${w.busy ? '<span class="soft">Leyendo archivos</span>' : ''}</div>
    ${mine.length ? `<div class="thumbs" style="margin-top:12px">${mine.map(([id, a]) => `<div>${thumbOf(id, a)}<button class="x" style="top:0;right:0" data-a="quitarClip" data-v="${id}" aria-label="Quitar ${esc(a.name)}"><i>×</i></button></div>`).join('')}</div>` : ''}</section>
    <section><h2>Video de referencia (opcional)</h2><p class="soft">Uno cuyo estilo te guste. Se copia el ritmo y el color, nunca las imágenes. Si es un Reel, descárgalo primero.</p><div class="row" style="margin-top:12px">${ref ? `<span>${esc(ref.name)}</span><button class="btn" data-a="quitarRef">Quitar</button>` : '<button class="btn" data-a="referencia">Elegir referencia</button>'}</div></section>
    <section><h2>Música (opcional)</h2><div class="row" style="margin-top:10px">${mus ? `<span>${esc(mus.name)}</span><button class="btn" data-a="quitarMus">Quitar</button>` : `<button class="btn" data-a="musica">Desde Archivos</button>${Object.entries(B.GROOVES).map(([k, v]) => `<button class="btn" data-a="base" data-v="${k}">${v[0]}</button>`).join('')}`}</div>${mus ? '' : '<p class="soft small" style="margin-top:8px">Las bases las crea la app y no tienen derechos de autor.</p>'}</section>
    <section><label for="textos"><h2>Textos en pantalla (opcional)</h2></label><textarea id="textos" rows="3" placeholder="Un texto por línea">${esc(w.texts)}</textarea></section><button class="go" data-a="analizar" ${mine.length && !w.busy ? '' : 'disabled'}>Analizar material</button>`;
  if (w.step === 2) h = head(2, 'Análisis') + `<section style="margin-top:20vh;display:grid;gap:16px"><h1>Analizando tu material</h1><progress id="barra" max="1" value="0"></progress><p id="paso" class="soft"></p><p class="soft small">Deja esta pantalla abierta. Todo pasa en tu celular.</p><button class="btn" data-a="cancelar">Cancelar</button></section>`;
  if (w.step === 3) h = head(3, 'Estilo') + (w.ref ? `<section style="display:grid;gap:14px"><h2>Lo que encontré en tu referencia</h2>${bars(w.ref)}<dl>${B.findings(w.ref).map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl><button class="card ${w.choice === 'ref' ? 'on' : ''}" data-a="elegir" data-v="ref"><b>Usar este estilo</b><span>Ritmo, transiciones y color de tu referencia</span></button></section>` : '')
    + `<section><h2>${w.ref ? 'O elige otro estilo' : 'Elige un estilo'}</h2><div class="grid" style="margin-top:10px">${Object.entries(B.STYLES).map(([k, s]) => `<button class="card ${w.choice === k ? 'on' : ''}" data-a="elegir" data-v="${k}"><b>${s.name}</b><span>${s.info}</span></button>`).join('')}</div></section>
    <section><h2>Formato y duración</h2><div class="row" style="margin:10px 0">${Object.keys(B.ASPECTS).map(k => `<button class="btn ${p.aspect === k ? 'on' : ''}" data-a="formatoW" data-v="${k}">${k}</button>`).join('')}</div><label class="sl">Duración <output id="segs">${w.secs} s</output><input id="secs" type="range" min="5" max="60" value="${w.secs}"></label></section><div class="row"><button class="go" data-a="proponer">Crear propuestas</button><button class="btn" data-a="paso1">Volver</button></div>`;
  if (w.step === 4) { const r = w.made[w.variant]; h = head(4, 'Propuestas') + `<section><h1 style="font-size:28px">Tres versiones con tu material</h1><div class="grid" style="margin-top:14px">${Object.entries(B.VARIANTS).map(([k, v]) => `<button class="card ${w.variant === k ? 'on' : ''}" data-a="variante" data-v="${k}"><b>${v[0]}</b><span>${v[1]}</span></button>`).join('')}</div></section>
    <div class="bars" style="height:84px">${r.project.clips.map(c => `<div style="flex:${B.len(c)} 1 0;border-radius:4px;overflow:hidden;background:var(--vid)">${img(c, r.project, c.s + c.d / 2)}</div>`).join('')}</div><section><h2>Decisiones de la IA</h2>${r.notes.map(n => `<p class="soft" style="margin-top:6px">${esc(n)}</p>`).join('')}</section><div class="row"><button class="go" data-a="usar">Abrir en el editor</button><button class="btn" data-a="paso3">Cambiar estilo</button></div>`; }
  const y = app.firstChild?.scrollTop || 0, same = app.dataset.step === String(w.step); app.innerHTML = `<div class="page">${h}</div>`; app.dataset.step = w.step; if (same) app.firstChild.scrollTop = y;
}
const bars = s => `<div class="bars" role="img" aria-label="Ritmo de las tomas">${s.shots.map(d => `<i style="flex:${d} 1 0"></i>`).join('')}</div>`;
const near = (a, t) => a.thumbs?.length ? a.thumbs.reduce((x, y) => Math.abs(y.t - t) < Math.abs(x.t - t) ? y : x).url : '';
const img = (c, p, t) => { const u = near(p.assets[c.asset], t); return u ? `<img alt="" style="width:100%;height:100%;object-fit:cover;display:block" src="${u}">` : ''; };
const thumbOf = (id, a) => a.thumbs?.[0] ? `<img alt="${esc(a.name)}" src="${a.thumbs[0].url}">` : `<img alt="${esc(a.name)}" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E">`;
async function analyze() {
  const w = S.w, p = w.p; w.texts = $('#textos')?.value ?? w.texts; w.step = 2; drawWizard(); const run = w.run = {}, alive = () => w.run === run && S.w === w;
  const jobs = Object.entries(p.assets).filter(([id, a]) => a.role !== 'musica' && (id === w.refId ? !w.ref : !a.study)), total = jobs.length + (p.music ? 1 : 0); let done = 0;
  const show = (f, t) => { const b = $('#barra'); if (b) { b.value = (done + f) / Math.max(1, total); if (t) $('#paso').textContent = t; } };
  try {
    for (const [id, a] of jobs) {
      show(0, id === w.refId ? 'Estudiando la referencia: cortes, ritmo y color' : `Revisando «${a.name}»`);
      if (id === w.refId) { const { frames } = await E.scan(id, v => show(v), alive); w.ref = B.studyReference(a.name, frames, a.dur, a.sound ? await E.beatsOf(id) : null); w.choice = 'ref'; w.secs = clamp(Math.round(a.dur), 5, 60); p.aspect = Object.entries(B.ASPECTS).reduce((x, y) => Math.abs(Math.log(y[1][0] / y[1][1] / (a.w / a.h))) < Math.abs(Math.log(x[1][0] / x[1][1] / (a.w / a.h))) ? y : x)[0]; }
      else await study(p, id, v => show(v), alive);
      done++;
    }
    if (p.music && !p.assets[p.music.asset].beats) { show(0, 'Buscando el ritmo de la música'); p.assets[p.music.asset].beats = await E.beatsOf(p.music.asset); }
    if (!alive()) return; w.step = 3; drawWizard();
  } catch (e) { if (!alive()) return; w.step = 1; drawWizard(); fail(e); }
}
function generate() {
  const w = S.w, style = w.choice === 'ref' ? w.ref : B.STYLES[w.choice]; w.made = {};
  for (const variant in B.VARIANTS) { const r = B.propose({ base: w.p, style, target: w.secs, texts: w.texts.split('\n'), variant }); if (w.ref) r.project.reference = w.ref; delete r.project.assets[w.refId]; w.made[variant] = r; }
  w.step = 4; drawWizard();
}

// ── Editor ───────────────────────────────────────────────────────────────
function editor() {
  S.screen = 'editor'; const p = S.p; delete app.dataset.step;
  app.innerHTML = `<div class="ed"><div class="top"><button class="ic" data-a="inicio" aria-label="Volver a los proyectos">${ic('atras')}</button><input id="nombre" type="text" aria-label="Nombre del proyecto" value="${esc(p.name)}"><button class="ic" id="des" data-a="deshacer" aria-label="Deshacer">${ic('des')}</button><button class="ic" id="reh" data-a="rehacer" aria-label="Rehacer">${ic('reh')}</button><button class="go" style="min-height:44px;padding:0 14px" data-a="exportar">Exportar</button></div>
  <div class="stage"><canvas id="visor" data-a="play" role="img" aria-label="Vista previa del video"></canvas></div><div class="trans"><span id="ahora"></span><button data-a="play" id="play" aria-label="Reproducir">${PLAY}</button><span id="total" class="soft"></span></div>
  <div class="tlw"><div class="tl" id="tl"><div class="in" id="in"></div></div><div class="head"></div></div><div class="dock" id="dock"></div></div>`;
  player?.pause(); player = new E.Player($('#visor'), onTime); player.load(p); bindTimeline(); timeline(); dock(); onTime(0);
  for (const id in p.assets) if (!p.assets[id].thumbs && p.assets[id].kind !== 'audio') study(p, id).then(() => { if (S.p === p) { timeline(); keep(); } }).catch(fail);
}
let quiet = 0;
function onTime(t) {
  const total = B.layout(S.p).total; $('#ahora').textContent = clock(t); $('#total').textContent = clock(total); const b = $('#play'); if (b.dataset.on !== String(!!player.playing)) { b.dataset.on = !!player.playing; b.innerHTML = player.playing ? PAUSE : PLAY; b.ariaLabel = player.playing ? 'Pausar' : 'Reproducir'; }
  const tl = $('#tl'), x = t * S.pps; if (player.playing || !S.touching) { if (Math.abs(tl.scrollLeft - x) > .8) { quiet = performance.now(); tl.scrollLeft = x; } }
}
function bindTimeline() {
  const tl = $('#tl');
  tl.addEventListener('scroll', () => { if (performance.now() - quiet < 120 && !S.touching || player.playing || S.drag) return; const t = clamp(tl.scrollLeft / S.pps, 0, B.layout(S.p).total); player.t = t; player.draw(); $('#ahora').textContent = clock(t); }, { passive: true });
  const down = () => { S.touching = true; clearTimeout(S.tt); if (player.playing) player.toggle(); }, up = () => { clearTimeout(S.tt); S.tt = setTimeout(() => S.touching = false, 900); };
  tl.addEventListener('touchstart', down, { passive: true }); tl.addEventListener('touchend', up, { passive: true }); tl.addEventListener('touchcancel', up, { passive: true }); tl.addEventListener('wheel', () => { down(); up(); }, { passive: true }); tl.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { down(); up(); } const h = e.target.closest('.h'); if (h) trim(e, h); });
}
function trim(e, h) {
  e.preventDefault(); const p = S.p, i = p.clips.findIndex(c => c.id === S.sel?.id), c = p.clips[i], a = p.assets[c.asset], left = h.classList.contains('a'), x0 = e.clientX, was = { s: c.s, d: c.d }, still = a.kind === 'foto', min = .2 * c.rate; S.drag = true; h.setPointerCapture(e.pointerId);
  const move = v => { let dx = (v.clientX - x0) / S.pps * c.rate; if (left) { dx = clamp(dx, still ? -30 : -was.s, was.d - min); c.s = still ? 0 : was.s + dx; c.d = was.d - dx; } else c.d = clamp(was.d + dx, min, still ? 60 : a.dur - was.s); h.parentNode.style.width = B.len(c) * S.pps + 'px'; $('#ahora').textContent = B.len(c).toFixed(1) + ' s'; };
  const end = () => { h.removeEventListener('pointermove', move); S.drag = false; if (c.d !== was.d) change(); }; h.addEventListener('pointermove', move); h.addEventListener('pointerup', end, { once: true }); h.addEventListener('pointercancel', end, { once: true });
}
function timeline() {
  const p = S.p, k = S.pps, { at, total } = B.layout(p), on = (t, id) => S.sel?.type === t && S.sel.id === id ? 'on' : '', step = k > 40 ? 2 : 5, ends = [], row = {};
  for (const t of [...p.texts].sort((a, b) => a.start - b.start)) { let r = ends.findIndex(e => e <= t.start + .01); if (r < 0) r = ends.length; ends[r] = t.start + t.dur; row[t.id] = r; }
  $('#in').innerHTML = `<div class="rule" style="left:${$('#tl').clientWidth / 2}px">${Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => `<span style="left:${i * step * k}px">${i * step}s</span>`).join('')}</div>
  <div class="lane" style="height:${Math.max(1, ends.length) * 32 - 2}px">${p.texts.map(t => `<button class="tx ${on('texto', t.id)}" data-a="sel" data-t="texto" data-v="${t.id}" style="top:${row[t.id] * 32}px;left:${t.start * k}px;width:${t.dur * k - 2}px">${esc(t.text)}</button>`).join('')}</div>
  <div class="lane v">${p.clips.map((c, i) => { const w = B.len(c) * k, n = clamp(Math.round(w / 46), 1, 24), a = p.assets[c.asset], s = on('clip', c.id); return `<div class="cl ${s}" role="button" tabindex="0" aria-label="Clip ${i + 1}: ${esc(a.name)}" data-a="sel" data-t="clip" data-v="${c.id}" style="width:${w}px">${a.thumbs ? Array.from({ length: n }, (_, j) => `<img alt="" src="${near(a, c.s + c.d * (j + .5) / n)}">`).join('') : ''}${c.tr !== 'corte' ? `<em>${B.TRANSITIONS[c.tr]}</em>` : ''}${s ? '<i class="h a"></i><i class="h b"></i>' : ''}</div>`; }).join('')}</div>
  <div class="lane">${p.music ? `<button class="mu ${on('musica', 'm')}" data-a="sel" data-t="musica" data-v="m" style="width:${Math.max(40, Math.min(p.assets[p.music.asset].dur, total) * k)}px">${esc(p.assets[p.music.asset].name)}</button>` : ''}</div>`;
  $('#in').style.width = total * k + $('#tl').clientWidth + 'px'; $('#des').disabled = !S.pos; $('#reh').disabled = S.pos >= S.hist.length - 1;
}
let saving; function keep() { if (!canStore) return; clearTimeout(saving); const p = S.p; saving = setTimeout(() => { p.updated = Date.now(); if (S.p === p && S.screen === 'editor' && p.clips.length) try { p.cover = E.cover($('#visor')); } catch {} E.store.save(p).catch(() => {}); }, 700); }
/** Lleva la línea blanca al elemento elegido si está fuera de él, para ver lo que se edita. */
function show(id, type) {
  const p = S.p, { at } = B.layout(p), i = type === 'clip' ? p.clips.findIndex(c => c.id === id) : -1, x = type === 'clip' ? { start: at[i], dur: B.len(p.clips[i]) } : p.texts.find(q => q.id === id);
  if (!x || (player.t >= x.start && player.t < x.start + x.dur)) return; if (player.playing) player.toggle(); player.t = x.start + Math.min(.6, x.dur / 2); player.draw(); onTime(player.t);
}
/** Cierra un cambio: historial, guardado y pantalla. */
function change(live) {
  const p = S.p; if (!live) { const j = JSON.stringify(slim(p)); if (j !== S.hist[S.pos]) { S.hist.splice(S.pos + 1); S.hist.push(j); if (S.hist.length > 80) S.hist.shift(); S.pos = S.hist.length - 1; } timeline(); keep(); }
  const total = B.layout(p).total; if (player.t > total) player.t = total; player.load(p); if (!player.playing) onTime(player.t);
}
function travel(d) { const n = S.pos + d; if (n < 0 || n >= S.hist.length) return; S.pos = n; Object.assign(S.p, JSON.parse(S.hist[n])); const s = S.sel; if (s && !(s.type === 'clip' ? S.p.clips : s.type === 'texto' ? S.p.texts : S.p.music ? [{ id: 'm' }] : []).some(v => v.id === s.id)) { S.sel = null; S.panel = null; } timeline(); player.load(S.p); onTime(player.t); dock(); keep(); }
const item = () => S.sel?.type === 'clip' ? S.p.clips.find(c => c.id === S.sel.id) : S.sel?.type === 'texto' ? S.p.texts.find(t => t.id === S.sel.id) : S.sel ? S.p.music : null;

// ── Herramientas ─────────────────────────────────────────────────────────
const TOOLS = { nada: [['agregar', 'mas', 'Agregar'], ['nuevoTexto', 'texto', 'Texto'], ['p:musica', 'musica', 'Música'], ['p:estilos', 'estilo', 'Estilo'], ['p:asistente', 'asis', 'Asistente'], ['p:formato', 'formato', 'Formato']],
  clip: [['dividir', 'cortar', 'Dividir'], ['p:filtro', 'filtro', 'Filtro'], ['p:color', 'color', 'Color'], ['p:cuadro', 'cuadro', 'Encuadre'], ['p:vel', 'vel', 'Velocidad'], ['p:trans', 'trans', 'Transición'], ['p:fx', 'fx', 'Efecto'], ['p:vol', 'vol', 'Volumen'], ['mover-', 'izq', 'Antes'], ['mover+', 'der', 'Después'], ['duplicar', 'dup', 'Duplicar'], ['borrar', 'borrar', 'Borrar']],
  texto: [['p:texto', 'editar', 'Editar'], ['borrar', 'borrar', 'Borrar']], musica: [['p:musica', 'musica', 'Ajustar'], ['borrar', 'borrar', 'Quitar']] };
const slider = (id, name, v, min, max, show, base) => `<label class="sl">${name}<output>${show(v)}</output><input type="range" id="${id}" data-r="${id}" min="${min}" max="${max}" step="any" value="${v}" data-base="${base}"></label>`, pct = v => Math.round(v * 100), opts = (list, now, a) => `<div class="opts">${Object.entries(list).map(([k, v]) => `<button class="btn ${k === now ? 'on' : ''}" data-a="${a}" data-v="${k}">${Array.isArray(v) ? v[0] : v}</button>`).join('')}</div>`;
const FX = { no: 'Sin efecto', acercar: 'Zoom lento', alejar: 'Alejar', golpe: 'Golpe de zoom', sacudida: 'Sacudida', destello: 'Destello' };
const ALL = '<button class="btn" data-a="aTodos">Usar en todos los clips</button>';
const PANELS = {
  filtro: c => ['Filtro', opts(B.FILTERS, c.filter, 'filtro') + ALL], color: c => ['Color', [['exp', 'Exposición'], ['bri', 'Brillo'], ['con', 'Contraste'], ['sat', 'Saturación'], ['temp', 'Temperatura'], ['vig', 'Viñeta', 0]].map(([k, n, m = -1]) => slider('adj.' + k, n, c.adj[k] || 0, m, 1, pct, 0)).join('') + ALL],
  cuadro: c => ['Encuadre', slider('scale', 'Tamaño', c.scale, .3, 3, pct, 1) + slider('x', 'Horizontal', c.x, -1.5, 1.5, pct, 0) + slider('y', 'Vertical', c.y, -1.5, 1.5, pct, 0) + opts({ '': 'Llenar', 1: 'Ver completo' }, c.fit ? '1' : '', 'ajuste')],
  vel: c => ['Velocidad', S.p.assets[c.asset].kind === 'foto' ? '<p class="soft">Las fotos no tienen velocidad. Arrastra sus bordes para cambiar cuánto duran.</p>' : opts({ .5: '0.5x lenta', .75: '0.75x', 1: 'Normal', 1.5: '1.5x', 2: '2x', 3: '3x' }, String(c.rate), 'veloc')],
  trans: c => ['Transición de entrada', S.p.clips[0] === c ? '<p class="soft">El primer clip no tiene transición de entrada. Elige otro clip.</p>' : opts(B.TRANSITIONS, c.tr, 'trans') + '<button class="btn" data-a="transTodos">Usar en todos los cortes</button>'], fx: c => ['Efecto', opts(FX, c.fx, 'fx')], vol: c => ['Volumen del clip', slider('vol', 'Volumen', c.vol, 0, 1, pct, 1) + '<button class="btn" data-a="mudo">Silenciar todos los clips</button>'],
  texto: t => ['Texto', `<textarea id="ttexto" rows="2" aria-label="Texto">${esc(t.text)}</textarea>` + opts(E.TEXTS, t.tpl, 'plantilla') + slider('size', 'Tamaño', t.size || 1, .5, 2, pct, 1) + slider('y', 'Altura en pantalla', t.y, .08, .92, pct, .3) + slider('start', 'Empieza en', t.start, 0, Math.max(.1, B.layout(S.p).total - .3), v => v.toFixed(1) + ' s', t.start) + slider('dur', 'Dura', t.dur, .3, 10, v => v.toFixed(1) + ' s', 2)],
  musica: () => { const m = S.p.music; return ['Música', (m ? `<p>${esc(S.p.assets[m.asset].name)}</p>` + slider('vol', 'Volumen', m.vol, 0, 1, pct, .8) + '<button class="btn" data-a="ritmo">Ajustar cortes al ritmo</button>' : '') + `<div class="opts"><button class="btn" data-a="musicaEd">${m ? 'Cambiar por un archivo' : 'Desde Archivos'}</button>${Object.entries(B.GROOVES).map(([k, v]) => `<button class="btn" data-a="baseEd" data-v="${k}">${v[0]}</button>`).join('')}</div>`]; },
  estilos: () => ['Cambiar el estilo', `<p class="soft small">Cambia ritmo, transiciones y color de los clips que ya tienes.</p>` + opts({ ...(S.p.reference ? { ref: 'Tu referencia' } : {}), ...Object.fromEntries(Object.entries(B.STYLES).map(([k, s]) => [k, s.name])) }, '', 'estilo')],
  formato: () => ['Formato', opts(Object.fromEntries(Object.keys(B.ASPECTS).map(k => [k, k])), S.p.aspect, 'formato')],
  asistente: () => ['Asistente', S.chat.map(m => `<div class="say ${m[0]}">${esc(m[1])}</div>`).join('') + `<form id="pedir" class="row" style="flex-wrap:nowrap"><input id="pedido" type="text" aria-label="Qué quieres cambiar" placeholder="Qué quieres cambiar" autocomplete="off"><button class="go" style="min-height:44px">Enviar</button></form>${S.chat.length ? '' : `<div class="opts" style="grid-template-columns:1fr">${B.EXAMPLES.map(x => `<button class="btn" style="text-align:left" data-a="ejemplo" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>`}`],
};
function dock() {
  const d = $('#dock'); if (!d) return;
  if (S.panel) { const top = d.querySelector('.panel')?.scrollTop || 0, [title, html] = PANELS[S.panel](item()); d.innerHTML = `<div class="panel"><header><b>${title}</b><button class="btn" data-a="listo">Listo</button></header>${html}</div>`; d.firstChild.scrollTop = S.panel === 'asistente' ? 1e6 : top; return; }
  d.innerHTML = `<div class="tools">${TOOLS[S.sel?.type || 'nada'].map(([a, i, n]) => `<button data-a="${a}">${ic(i)}${n}</button>`).join('')}</div>`;
}
async function addClips(list) {
  const p = S.p; let at = p.clips.length; const sel = p.clips.findIndex(c => c.id === S.sel?.id); if (sel >= 0) at = sel + 1;
  for (const f of list) try { toast('Agregando ' + (f.name || 'archivo')); const id = await addFile(p, f, 'propio'), a = p.assets[id]; p.clips.splice(at++, 0, Object.assign(B.newClip(id, 0, a.kind === 'foto' ? 3 : a.dur), p.music ? { vol: .12 } : {})); change(); study(p, id).then(() => { if (S.p === p && S.screen === 'editor') { timeline(); keep(); } }).catch(fail); } catch (e) { fail(e); }
  $('#toast').hidden = true;
}
async function setMusic(p, file) { const id = await addFile(p, file, 'musica'); p.music = { asset: id, vol: .8 }; return id; }
const grooveFile = k => E.wavFile(B.groove(k, 62), 44100, B.GROOVES[k][0]);

// ── Exportar ─────────────────────────────────────────────────────────────
const X = { short: 1080, fps: 30, quality: 1 };
function exportSheet() {
  const p = S.p, { total } = B.layout(p); if (!p.clips.length) return toast('Agrega al menos un clip para exportar.'); player.pause(); onTime(player.t);
  const [w, h] = B.ASPECTS[p.aspect].map(v => Math.round(v * X.short / Math.min(...B.ASPECTS[p.aspect]))), mb = E.bitrate(w, h, X.fps, X.quality) * total / 8e6, set = (k, o) => `<div class="row">${o.map(([v, n]) => `<button class="btn ${X[k] === v ? 'on' : ''}" data-a="x:${k}" data-v="${v}">${n}</button>`).join('')}</div>`; over.hidden = false;
  over.innerHTML = `<div><h1>Exportar</h1><section><h2>Resolución</h2>${set('short', [[720, '720p'], [1080, '1080p']])}</section><section><h2>Cuadros por segundo</h2>${set('fps', [[24, '24'], [30, '30'], [60, '60']])}</section><section><h2>Calidad</h2>${set('quality', [[0, 'Ligera'], [1, 'Recomendada'], [2, 'Máxima']])}</section><p class="soft">${w} × ${h}, unos ${Math.max(1, Math.ceil(mb))} MB en MP4</p><button class="go" data-a="render">Exportar video</button><button class="btn" data-a="cerrar">Volver</button></div>`;
}
async function render() {
  const run = S.run = {}, p = structuredClone(S.p); let awake; navigator.wakeLock?.request('screen').then(l => { awake = l; if (S.run !== run) l.release(); }).catch(() => {}); over.innerHTML = `<div><h1>Exportando</h1><progress id="xp" max="1" value="0"></progress><p id="xt" class="soft">Preparando</p><p class="soft small">Deja esta pantalla abierta hasta que termine.</p><button class="btn" data-a="cerrar">Cancelar</button></div>`; const t0 = performance.now();
  try {
    const blob = await E.exportVideo(p, X, v => { if (S.run !== run || !$('#xp')) return; $('#xp').value = v; const left = v > .05 ? (performance.now() - t0) / v * (1 - v) / 1000 : 0; $('#xt').textContent = `${Math.round(v * 100)} %` + (left > 3 ? `, faltan unos ${Math.ceil(left)} segundos` : ''); }, () => S.run === run);
    S.out = { blob, name: (p.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Video') + '.mp4' }; if (S.url) URL.revokeObjectURL(S.url); S.url = URL.createObjectURL(blob);
    over.innerHTML = `<div><h1>Tu video está listo</h1><video controls playsinline src="${S.url}"></video><button class="go" data-a="guardar">Guardar o compartir</button><p class="soft small">En el menú que se abre, elige «Guardar video» para que quede en Fotos.</p><button class="btn" data-a="cerrar">Seguir editando</button></div>`; S.exported = blob.size;
  } catch (e) { if (S.run === run) { exportSheet(); fail(e); } } finally { awake?.release().catch(() => {}); }
}
async function saveOut() {
  const { blob, name } = S.out, file = new File([blob], name, { type: 'video/mp4' });
  // Dentro de Claude guarda la app; en una página propia, el menú de compartir del iPhone.
  const d = window.claude?.use ? await window.claude.use('downloads').catch(() => null) : null;
  if (d) try { await d.save({ filename: name, data: blob }); return; } catch (e) { if (e.code === 'declined') return; if (e.code === 'rate_limited') return toast('Ya hay una ventana de guardar abierta.'); return toast('Aquí no se puede guardar. Abre esta página en Safari e intenta de nuevo.'); }
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = S.url; a.download = name; document.body.append(a); a.click(); a.remove();
}

// ── Toques ───────────────────────────────────────────────────────────────
const wfiles = async (accept, many, f) => { const list = await pick(accept, many), w = S.w; if (!list.length) return; w.texts = $('#textos')?.value ?? w.texts; w.busy = true; drawWizard(); for (const x of list) try { await f(x); } catch (e) { fail(e); } w.busy = false; if (S.w === w) drawWizard(); };
const A = {
  nuevo: wizard, vacio: () => openProject(B.newProject('Proyecto ' + (S.list.length + 1))), abrir: v => openProject(structuredClone(S.list.find(p => p.id === v))),
  borrarProyecto: v => { const p = S.list.find(q => q.id === v); over.hidden = false; over.innerHTML = `<div><h1>¿Borrar «${esc(p.name)}»?</h1><p class="soft">Tus videos originales no se tocan.</p><button class="go" data-a="siBorrar" data-v="${esc(v)}">Borrar</button><button class="btn" data-a="cerrar">Cancelar</button></div>`; },
  siBorrar: async v => { const p = S.list.find(q => q.id === v), used = new Set(S.list.filter(q => q.id !== v).flatMap(q => Object.keys(q.assets))); await E.store.remove(v); for (const id in p.assets) if (!used.has(id)) { E.store.dropFile(id).catch(() => {}); E.forget(id); } home(); },
  salir: () => { const w = S.w; S.w = null; for (const id in w.p.assets) { E.store.dropFile(id).catch(() => {}); E.forget(id); } home(); }, inicio: async () => { player.pause(); clearTimeout(saving); const p = S.p; p.updated = Date.now(); if (p.clips.length) { try { p.cover = E.cover($('#visor')); } catch {} if (canStore) await E.store.save(p).catch(() => {}); } home(); },
  misClips: () => wfiles(VISUAL, true, async f => { const p = S.w.p, id = await addFile(p, f, 'propio'); quickThumb(p, id); }), quitarClip: v => { delete S.w.p.assets[v]; E.forget(v); E.store.dropFile(v).catch(() => {}); S.w.texts = $('#textos').value; drawWizard(); },
  referencia: () => wfiles('video/*', false, async f => { const p = S.w.p, id = await addFile(p, f, 'referencia'); if (p.assets[id].kind !== 'video') { delete p.assets[id]; throw new Error('La referencia debe ser un video.'); } S.w.refId = id; S.w.ref = null; }), quitarRef: () => { const w = S.w; delete w.p.assets[w.refId]; w.refId = w.ref = null; if (w.choice === 'ref') w.choice = 'dinamico'; w.texts = $('#textos').value; drawWizard(); },
  musica: () => wfiles(SOUND, false, f => setMusic(S.w.p, f)), base: async v => { const w = S.w; w.texts = $('#textos').value; w.busy = true; drawWizard(); try { await setMusic(w.p, grooveFile(v)); } catch (e) { fail(e); } w.busy = false; drawWizard(); }, quitarMus: () => { const w = S.w; delete w.p.assets[w.p.music.asset]; w.p.music = null; w.texts = $('#textos').value; drawWizard(); },
  analizar: analyze, cancelar: () => { S.w.run = null; S.w.step = 1; drawWizard(); }, paso1: () => { S.w.step = 1; drawWizard(); }, paso3: () => { S.w.step = 3; drawWizard(); }, elegir: v => { S.w.choice = v; drawWizard(); }, formatoW: v => { S.w.p.aspect = v; drawWizard(); }, proponer: generate, variante: v => { S.w.variant = v; drawWizard(); },
  usar: () => { const w = S.w, p = w.made[w.variant].project; S.w = null; canStore && E.store.save(p).catch(() => {}); openProject(p); },
  play: () => { if (B.layout(S.p).total) player.toggle(); }, deshacer: () => travel(-1), rehacer: () => travel(1), exportar: exportSheet, render, guardar: saveOut, cerrar: () => { S.run = null; over.hidden = true; over.innerHTML = ''; },
  sel: (v, e) => { const t = e.dataset.t, same = S.sel?.id === v; S.sel = same && !S.panel ? null : { type: t, id: v }; if (S.panel) S.panel = null; if (t === 'texto' && !same) S.panel = 'texto'; if (S.sel && t !== 'musica') show(v, t); timeline(); dock(); }, listo: () => { S.panel = null; if (S.sel?.type === 'texto') { S.sel = null; timeline(); } dock(); change(); },
  agregar: async () => { const l = await pick(VISUAL, true); if (l.length) addClips(l); }, nuevoTexto: () => { const p = S.p, total = B.layout(p).total; if (!total) return toast('Primero agrega un clip.'); const start = Math.min(player.t, Math.max(0, total - 1)), t = { id: B.uid(), text: 'Tu texto', start, dur: Math.min(3, total - start), tpl: 'impacto', y: .28, size: 1 }, busy = p.texts.filter(q => q.start < start + t.dur && q.start + q.dur > start); t.y = [.28, .5, .7, .16].find(y => busy.every(q => Math.abs(q.y - y) > .11)) ?? .28; p.texts.push(t); S.sel = { type: 'texto', id: t.id }; S.panel = 'texto'; player.t = Math.min(total, start + .5); change(); dock(); $('#ttexto').select(); },
  dividir: () => { const i = B.splitAt(S.p, player.t); if (i < 0) return toast('Pon la línea blanca dentro de un clip para dividirlo.'); S.sel = { type: 'clip', id: S.p.clips[i].id }; change(); }, 'mover-': () => shift(-1), 'mover+': () => shift(1),
  duplicar: () => { const l = S.p.clips, i = l.findIndex(c => c.id === S.sel.id), c = { ...structuredClone(l[i]), id: B.uid() }; l.splice(i + 1, 0, c); S.sel.id = c.id; change(); }, borrar: () => { const p = S.p, { type, id } = S.sel; if (type === 'clip') p.clips = p.clips.filter(c => c.id !== id); else if (type === 'texto') p.texts = p.texts.filter(t => t.id !== id); else p.music = null; S.sel = null; S.panel = null; change(); dock(); },
  filtro: v => put(c => c.filter = v), ajuste: v => put(c => { c.fit = !!v; if (v) c.x = c.y = 0; }), veloc: v => put(c => c.rate = +v), fx: v => { put(c => c.fx = v); replay(); }, trans: v => { put(c => { c.tr = v; c.trd = B.TR_TIME[v]; }); replay(-.5); }, plantilla: v => put(t => t.tpl = v),
  aTodos: () => { const c = item(); for (const q of S.p.clips) { if (S.panel === 'filtro') q.filter = c.filter; else q.adj = { ...c.adj }; } change(); toast('Aplicado a todos los clips.'); }, transTodos: () => { const c = item(); S.p.clips.forEach((q, i) => { if (i) { q.tr = c.tr; q.trd = c.trd; } }); change(); toast('Aplicada a todos los cortes.'); }, mudo: () => { for (const c of S.p.clips) c.vol = 0; change(); dock(); },
  musicaEd: async () => { const [f] = await pick(SOUND); if (f) newMusic(f); }, baseEd: v => newMusic(grooveFile(v)), ritmo: () => ask('Sincroniza los cortes con la música', true), estilo: v => { B.restyle(S.p, v === 'ref' ? S.p.reference : B.STYLES[v]); S.sel = null; change(); toast('Estilo aplicado. Puedes deshacerlo.'); }, formato: v => { S.p.aspect = v; B.reframeAll(S.p); change(); dock(); }, ejemplo: v => ask(v),
};
function put(f) { f(item()); change(); dock(); }
function replay(d = 0) { const i = S.p.clips.findIndex(c => c.id === S.sel?.id); if (i < 0) return; player.t = Math.max(0, B.layout(S.p).at[i] + d); player.play(); clearTimeout(S.rp); S.rp = setTimeout(() => { if (player.playing) player.toggle(); }, 1800); }
function shift(d) { const l = S.p.clips, i = l.findIndex(c => c.id === S.sel.id), j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; player.t = B.layout(S.p).at[j] + .01; change(); }
async function quickThumb(p, id) { try { const { frames, thumbs } = await E.scan(id); const a = p.assets[id]; if (!a) return; a.study = B.studyClip(frames, a.kind === 'foto' ? .5 : a.dur); if (a.kind === 'foto') a.study.moments[0].s = .6; a.thumbs = thumbs; if (S.w?.p === p && S.w.step === 1) { S.w.texts = $('#textos')?.value ?? S.w.texts; const t = document.activeElement?.id; if (t !== 'textos') drawWizard(); } } catch (e) { console.warn(e); } }
async function newMusic(f) { const p = S.p; try { toast('Buscando el ritmo'); const id = await setMusic(p, f); p.assets[id].beats = await E.beatsOf(id); if (S.p !== p) return; S.sel = { type: 'musica', id: 'm' }; S.panel = 'musica'; change(); dock(); $('#toast').hidden = true; } catch (e) { fail(e); } }
function ask(text, silent) { text = text.trim(); if (!text) return; if (!S.p.clips.length) return toast('Primero agrega un clip.'); const said = B.instruct(S.p, text, S.p.reference); if (silent) toast(said.join(' ')); else S.chat.push(['me', text], ...said.map(m => ['', m])); S.sel = silent ? S.sel : null; change(); dock(); }
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled || S.drag) return; const a = b.dataset.a, v = b.dataset.v; if (a.startsWith('p:')) { S.panel = a.slice(2); dock(); return; } if (a.startsWith('x:')) { X[a.slice(2)] = +v; exportSheet(); return; } try { Promise.resolve(A[a](v, b)).catch(fail); } catch (err) { fail(err); } });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'pedir') ask($('#pedido').value); });
document.addEventListener('input', e => {
  const t = e.target; if (t.id === 'secs') { S.w.secs = +t.value; $('#segs').textContent = t.value + ' s'; } if (t.id === 'textos') S.w.texts = t.value; if (t.id === 'ttexto') { item().text = t.value; change(true); }
  const k = t.dataset.r; if (!k) return; let v = +t.value; const base = +t.dataset.base, span = t.max - t.min; if (Math.abs(v - base) < span * .02 && k !== 'start') v = base; const o = item(); if (k.startsWith('adj.')) o.adj = { ...o.adj, [k.slice(4)]: v }; else o[k] = v; t.previousElementSibling.textContent = k === 'start' || k === 'dur' ? v.toFixed(1) + ' s' : pct(v); if (S.sel?.type === 'texto') player.t = clamp(player.t, o.start + .4, o.start + o.dur - .1); change(true);
});
document.addEventListener('change', e => { if (S.screen !== 'editor') return; if (e.target.dataset.r || e.target.id === 'ttexto') change(); if (e.target.id === 'nombre') { S.p.name = e.target.value.trim() || 'Mi video'; change(); } });
document.addEventListener('keydown', e => { if (S.screen !== 'editor' || /INPUT|TEXTAREA/.test(e.target.tagName) || !over.hidden) return; if (e.code === 'Space') { e.preventDefault(); A.play(); } if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); travel(e.shiftKey ? 1 : -1); } if (e.key === 'Enter' && e.target.dataset.a) e.target.click(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && player?.playing) player.toggle(); });
addEventListener('resize', () => { if (S.screen === 'editor') { timeline(); onTime(player.t); } });
window.claude?.hot?.snapshot?.(() => ({ id: S.screen === 'editor' ? S.p.id : null }));
async function start(d) { await home(); const p = d?.id && S.list.find(q => q.id === d.id); if (p) await openProject(structuredClone(p)).catch(fail); }
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
export { S, A, addFile, E, B };

// En una página propia: abre sin internet y pide al navegador que no borre los proyectos.
if (!window.claude && isSecureContext && location.hostname !== 'localhost' || new URLSearchParams(location.search).has('sw')) { navigator.serviceWorker?.register('sw.js').catch(() => {}); navigator.storage?.persist?.().catch(() => {}); }
