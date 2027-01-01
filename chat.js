// Chat de la tienda: la burbuja de la esquina. Quien pregunta nunca sale de la página.
// Cada mensaje entra a "preguntas" en Firebase (desde aquí solo se puede crear, no leer) y sale en Retro Zone Control.
// La respuesta se lee en chats/<código>: el código es largo, al azar y solo lo tiene el aparato de quien preguntó.
// Primero atiende el asistente (bot.js); cuando hace falta, la conversación pasa a Retro Zone y el asistente se calla.
// Uso: un botón con data-chat="Nombre de la cámara" abre el chat hablando de esa cámara.
(() => {
  const P = "projects/retro-zone-store/databases/(default)/documents", FS = "https://firestore.googleapis.com/v1/" + P, KEY = "?key=AIzaSyCuSgJT5emwGKrw3pbL9bmO8u78Gw95T0E";
  const WA = "573002507850", GUARDA = "rz-chat";
  const BASE = new URL(".", document.currentScript.src).href;
  const azar = n => { const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", o = []; while (o.length < n) for (const x of crypto.getRandomValues(new Uint8Array(n))) if (x < 228 && o.length < n) o.push(a[x % 57]); return o.join(""); };
  const nuevo = () => ({id:azar(32), nombre:"", tel:"", cam:"", log:[], r:0, sinVer:0, act:0, modo:"bot", env:0, st:{}, motivo:""});
  let C = nuevo();
  try{ const d = JSON.parse(localStorage.getItem(GUARDA) || "null"); if (d && /^[A-Za-z0-9]{32}$/.test(d.id) && Array.isArray(d.log)) C = Object.assign(C, d); }catch(e){}
  // Una conversación vieja empieza otra vez con el asistente.
  if (C.modo !== "bot" && Date.now() - C.act > 432e5 && !C.sinVer){ C.modo = "bot"; C.st = {}; }
  if (C.modo === "datos") C.modo = "bot";
  const guarda = () => { C.log = C.log.slice(-80); try{ localStorage.setItem(GUARDA, JSON.stringify(C)); }catch(e){} };

  const css = document.createElement("style");
  css.textContent = `
  .rzb,.rzc{--b:light-dark(#FFFFFF,#1C1729);--i:light-dark(#2A1155,#EEE9F7);--m:light-dark(#5E577A,#A69FBA);--l:light-dark(#DDD6EC,#3A3152);--p:light-dark(#F2EEFA,#2A2340);--a:#4A1F9E;box-sizing:border-box;font:16px/1.45 "Instrument Sans","Inter Tight",system-ui,-apple-system,"Segoe UI",sans-serif}
  .rzc *{box-sizing:border-box}
  .rzb{position:fixed;right:max(16px,env(safe-area-inset-right,0px));bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:30;width:60px;height:60px;padding:0;border:0;border-radius:50%;background:var(--a);color:#fff;display:grid;place-items:center;cursor:pointer;box-shadow:0 6px 22px rgba(0,0,0,.28)}
  .rzb:hover{background:#3B1782}
  .rzb svg{width:30px;height:30px}
  .rzb b{position:absolute;top:-3px;right:-3px;min-width:23px;height:23px;padding:0 6px;border-radius:12px;background:#B3263A;color:#fff;font-size:13px;line-height:23px;text-align:center}
  body:has(.cbar) .rzb{bottom:calc(88px + env(safe-area-inset-bottom,0px))}
  .rzc{position:fixed;z-index:60;right:max(16px,env(safe-area-inset-right,0px));bottom:calc(16px + env(safe-area-inset-bottom,0px));width:380px;height:min(680px,calc(100dvh - 32px));display:flex;flex-direction:column;background:var(--b);color:var(--i);border:1px solid var(--l);border-radius:20px;overflow:hidden;box-shadow:0 14px 50px rgba(0,0,0,.3)}
  .rzc[hidden],.rzb[hidden],.rzc [hidden]{display:none!important}
  @media(max-width:600px){.rzc{left:0;right:0;bottom:0;width:auto;height:min(680px,86dvh);border-radius:20px 20px 0 0;padding-bottom:env(safe-area-inset-bottom,0px)}}
  .rzc header{all:unset;display:flex;align-items:center;gap:12px;padding:14px 8px 14px 18px;background:#2A1155;color:#fff}
  .rzc header div{flex:1;min-width:0}
  .rzc header strong{display:block;font-weight:600}
  .rzc header small{display:block;font-size:13px;color:#D9D2F0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .rzc .x{width:44px;height:44px;border:0;background:none;color:#fff;font-size:24px;line-height:1;cursor:pointer}
  .rzc .ms{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}
  .rzc .ms p{margin:0;max-width:84%;padding:9px 13px;border-radius:16px;white-space:pre-wrap;overflow-wrap:anywhere;background:var(--p);align-self:flex-start}
  .rzc .ms p.yo{align-self:flex-end;background:var(--a);color:#fff}
  .rzc .ms p.esc{color:var(--m)}
  .rzc .cs{display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%}
  .rzc .cs>div{display:flex;flex-direction:column;border:1px solid var(--l);border-radius:14px;overflow:hidden}
  .rzc .cs .ver{all:unset;box-sizing:border-box;cursor:pointer;display:block;flex:1;padding-bottom:4px}
  .rzc .cs .ver:focus-visible{outline:2px solid var(--a);outline-offset:-2px}
  .rzc .cs .ft{display:block;aspect-ratio:1/1;background:#EFEFF0;isolation:isolate;overflow:hidden}
  .rzc .cs img{mix-blend-mode:multiply;display:block;width:100%;height:100%;object-fit:cover}
  .rzc .cs strong,.rzc .cs em{display:block;padding:7px 10px 0;font-size:14px;line-height:1.25;font-weight:600;font-style:normal;color:var(--i)}
  .rzc .cs em{padding-top:2px;font-weight:400}
  .rzc .cs .lq{min-height:44px;margin:4px 8px 8px;border:0;border-radius:10px;background:var(--p);color:var(--i);font:inherit;font-size:14px;font-weight:600;cursor:pointer}
  .rzc .gf{display:flex;gap:8px;width:100%;overflow-x:auto;scroll-snap-type:x mandatory;flex:none}
  .rzc .gf img{width:72%;aspect-ratio:1/1;object-fit:cover;border-radius:14px;flex:none;scroll-snap-align:start}
  .rzc .op{display:flex;flex-wrap:wrap;gap:8px}
  .rzc .op button,.rzc .op a{display:inline-flex;align-items:center;min-height:44px;padding:0 15px;border:1px solid light-dark(#4A1F9E,#A78BFA);border-radius:22px;background:none;color:light-dark(#4A1F9E,#C9B6FF);font:inherit;font-size:15px;text-decoration:none;cursor:pointer}
  .rzc .ms>span{align-self:center;font-size:13px;color:var(--m);text-align:center}
  .rzc form{display:grid;gap:8px;padding:12px;border-top:1px solid var(--l);margin:0}
  .rzc .dos{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .rzc input,.rzc textarea{width:100%;min-height:46px;margin:0;padding:11px 13px;border:1px solid var(--l);border-radius:12px;background:var(--b);color:var(--i);font:inherit;resize:none}
  .rzc input::placeholder,.rzc textarea::placeholder{color:var(--m);opacity:1}
  .rzc .fila{display:flex;gap:8px;align-items:flex-end}
  .rzc .fila textarea{flex:1}
  .rzc .en{flex:none;min-height:46px;padding:0 18px;border:0;border-radius:12px;background:var(--a);color:#fff;font:inherit;font-weight:600;cursor:pointer}
  .rzc .en:disabled{opacity:.6}
  .rzc .er{margin:0;font-size:14px;color:light-dark(#A82E3B,#F2A0AA)}
  .rzc .er a{color:inherit;font-weight:600}
  .rzc :focus-visible,.rzb:focus-visible{outline:2px solid var(--a);outline-offset:2px}
  .rzc header :focus-visible{outline-color:#fff}`;
  document.head.append(css);
  const b = document.createElement("button");
  b.className = "rzb"; b.type = "button";
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 5h16v11h-9l-5 4v-4H4z"/><path d="M8.5 10.500h.01M12 10.500h.01M15.500 10.500h.01" stroke-width="2.4"/></svg><b hidden></b>'.replaceAll(".500", ".5");
  const c = document.createElement("section");
  c.className = "rzc"; c.hidden = true; c.setAttribute("role", "dialog"); c.setAttribute("aria-label", "Chat con Retro Zone");
  c.innerHTML = '<header><div><strong>Retro Zone</strong><small></small></div><button class="x" type="button" aria-label="Cerrar chat">×</button></header><div class="ms" aria-live="polite"></div><form novalidate><div class="dos"><input name="nombre" autocomplete="name" maxlength="60" placeholder="Tu nombre" aria-label="Tu nombre"><input name="tel" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" placeholder="Celular (opcional)" aria-label="Tu celular, opcional"></div><div class="fila"><textarea name="txt" rows="1" maxlength="1000" placeholder="Escribe aquí" aria-label="Tu mensaje"></textarea><button class="en">Enviar</button></div><p class="er" role="alert" hidden></p></form>';
  document.body.append(b, c);
  const $ = s => c.querySelector(s), ms = $(".ms"), f = $("form"), er = $(".er"), num = b.querySelector("b");
  const E = f.elements;

  // ---------- asistente ----------
  let L = null, bajando = null, escribe = false;
  const catalogo = () => bajando = bajando || (async () => {
    try{
      const r = await fetch(FS + "/publico/catalogo" + KEY); if (!r.ok) throw 0;
      L = JSON.parse((await r.json()).fields.json.stringValue).camaras || [];
    }catch(e){ bajando = null; L = L || []; }
  })();
  const deCam = () => (L || []).find(x => window.rzBot && window.rzBot.nombre(x) === C.cam);
  function dice(r){
    const ids = (r.prods || []).map(x => x.id);
    C.log.push({bot:1, t:r.t, prods:ids, fotos:r.fotos, ops:r.luego ? [] : r.ops, enlace:r.enlace});
    if (r.luego) C.log.push({bot:1, t:r.luego, ops:r.ops});
    C.act = Date.now(); guarda(); pinta();
  }
  async function asiste(txt, callado){
    if (!callado) C.log.push({yo:1, t:txt});
    escribe = true; guarda(); pinta();
    await Promise.all([catalogo(), new Promise(r => setTimeout(r, 650))]);
    escribe = false;
    if (C.modo !== "bot"){ pinta(); return; }
    if (!window.rzBot || !L.length){ aPersona("No pudo abrir el catálogo", "Ahora no puedo abrir el catálogo. Te paso con una persona de Retro Zone."); return; }
    const r = window.rzBot.responde(txt, L, C.st), x = L.find(y => y.id === C.st.id);
    if (x) C.cam = window.rzBot.nombre(x).slice(0, 110);
    if (r.pasa) aPersona(r.pasa, r.t); else dice(r);
  }
  function aPersona(motivo, t){
    C.motivo = motivo;
    const h = Number(new Intl.DateTimeFormat("en-US", {timeZone:"America/Bogota", hour:"numeric", hourCycle:"h23"}).format(new Date()));
    if (h >= 21 || h < 8) t += " A esta hora puede que te respondamos en la mañana.";
    if (C.nombre){ C.log.push({bot:1, t}); guarda(); pinta(); manda(resumen(), true); return; }
    C.modo = "datos"; C.log.push({bot:1, t:t + "\n\n¿Cómo te llamas? Si quieres, deja también tu celular."}); guarda(); pinta();
    if (!c.hidden) E.nombre.focus({preventScroll:true});
  }
  // Lo que recibe Retro Zone: el motivo y lo último que hablaron.
  function resumen(){
    const cab = C.motivo + "\n\nLo que habló con el asistente:\n", l = C.log.slice(0, -1).filter(m => m.yo || m.bot).slice(-12).map(m => (m.yo ? "— " : "Asistente: ") + m.t.replace(/\s+/g, " ").slice(0, m.yo ? 200 : 90));
    while (l.length && (cab + l.join("\n")).length > 980) l.shift();
    return (cab + l.join("\n")).slice(0, 990);
  }

  function pinta(){
    ms.textContent = "";
    const crea = (tag, t, cl) => { const e = document.createElement(tag); e.textContent = t; if (cl) e.className = cl; return e; }, pon = (...x) => ms.append(crea(...x));
    let cam = "", previo = null;
    C.log.forEach((m, i) => {
      if (m.persona && m.cam && m.cam !== cam){ cam = m.cam; pon("span", "Sobre: " + cam); }
      pon("p", m.t, m.yo ? "yo" : "");
      const de = m.fotos && (L || []).find(x => x.id === m.fotos), fs = de ? (de.fotos || []).filter(x => /^fotos\/[\w-]+\.jpg$/.test(x)).slice(0, 8) : [];
      if (fs.length){
        const g = crea("div", "", "gf"); g.tabIndex = 0; g.setAttribute("role", "group"); g.setAttribute("aria-label", "Fotos de " + window.rzBot.nombre(de) + ", desliza para ver más");
        fs.forEach((x, k) => { const im = new Image(); im.alt = "Foto " + (k + 1) + " de " + fs.length; im.src = BASE + x; g.append(im); });
        ms.append(g);
      }
      const ps = (m.prods || []).map(id => (L || []).find(x => x.id === id)).filter(Boolean);
      if (ps.length){
        const g = crea("div", "", "cs");
        ps.forEach(x => {
          const d = crea("div", ""), v = crea("button", "", "ver"), ft = crea("span", "", "ft"), n = window.rzBot.nombre(x), q = crea("button", x.tipo === "Accesorio" ? "Lo quiero" : "La quiero", "lq");
          v.type = q.type = "button"; v.setAttribute("aria-label", n + ", " + window.rzBot.money(x.precio) + ", ver"); q.setAttribute("aria-label", "Quiero: " + n);
          if ((x.fotos || [])[0] && /^fotos\/[\w-]+\.jpg$/.test(x.fotos[0])){ const im = new Image(); im.alt = ""; im.loading = "lazy"; im.src = BASE + x.fotos[0]; ft.append(im); }
          v.append(ft, crea("strong", n), crea("em", window.rzBot.money(x.precio)));
          v.addEventListener("click", () => ver(x));
          q.addEventListener("click", () => { if (C.modo === "bot" && !escribe) asiste("Quiero " + (x.tipo === "Accesorio" ? "el " : "la ") + n); });
          if (C.modo !== "bot") q.hidden = true;
          d.append(v, q); g.append(d);
        });
        ms.append(g);
      }
      // Los botones solo salen en lo último que dijo el asistente.
      if (i === C.log.length - 1 && m.bot && C.modo === "bot" && !escribe && ((m.ops || []).length || m.enlace)){
        const o = crea("div", "", "op");
        if (m.enlace){ const a = crea("a", m.enlace[0]); a.href = BASE + m.enlace[1]; o.append(a); }
        (m.ops || []).forEach(t => { const k = crea("button", t); k.type = "button"; k.addEventListener("click", () => asiste(t)); o.append(k); });
        ms.append(o);
      }
      previo = m;
    });
    if (escribe) pon("p", "Escribiendo…", "esc");
    if (C.modo === "persona" && previo && (previo.yo || previo.bot)) pon("span", C.tel ? "Retro Zone ya recibió tu mensaje. Te respondemos por aquí o a tu celular." : "Retro Zone ya recibió tu mensaje. Te respondemos por aquí: deja esta página abierta o vuelve más tarde.");
    $("small").textContent = C.modo === "bot" ? "Asistente virtual" : C.modo === "datos" ? "Te pasamos con una persona" : C.cam ? "Sobre: " + C.cam : "Te responde una persona";
    $(".dos").hidden = C.modo !== "datos"; E.txt.hidden = C.modo === "datos"; $(".fila").style.justifyContent = "flex-end";
    num.hidden = !C.sinVer; num.textContent = C.sinVer;
    b.setAttribute("aria-label", C.sinVer ? "Abrir chat, " + C.sinVer + " sin leer" : "Abrir chat");
    // Con el asistente se lee desde la última pregunta; con una persona, desde lo más nuevo.
    const yo = C.modo === "bot" && !escribe && [...ms.querySelectorAll("p.yo")].pop();
    ms.scrollTop = yo ? ms.scrollTop + yo.getBoundingClientRect().top - ms.getBoundingClientRect().top - 12 : ms.scrollHeight;
  }
  // Muestra el producto dentro del chat, sin salir ni cambiar de página.
  function ver(x){
    if (escribe || C.modo === "datos") return;
    C.cam = window.rzBot.nombre(x).slice(0, 110);
    C.log.push({yo:1, t:"Ver " + C.cam});
    dice(window.rzBot.ficha(x, C.st));
  }
  let antes = null;
  function abre(cam){
    const otra = cam && cam !== C.cam; antes = document.activeElement; if (cam) C.cam = cam.slice(0, 110);
    C.sinVer = 0; c.hidden = false; b.hidden = true; er.hidden = true; if (C.modo === "datos") C.modo = "bot";
    guarda(); pinta(); E.txt.focus({preventScroll:true}); programa(0);
    if (C.modo === "bot" && (!C.log.length || otra)){ escribe = true; pinta(); catalogo().then(() => { escribe = false; const x = otra && deCam(); if (x) C.st = {id:x.id}; if (window.rzBot) dice(window.rzBot.saludo(x)); else { C.log.push({bot:1, t:"¡Hola! 👋 ¿En qué te ayudamos?"}); pinta(); } }); }
    else if (!L) catalogo().then(pinta);
  }
  function cierra(){ c.hidden = true; b.hidden = false; guarda(); if (antes && antes.isConnected && antes !== document.body) antes.focus({preventScroll:true}); else b.focus({preventScroll:true}); programa(); }

  // ---------- respuestas ----------
  let reloj = 0;
  async function mira(){
    try{
      const r = await fetch(FS + "/chats/" + C.id + KEY + "&mask.fieldPaths=r", {cache:"no-store"});
      if (!r.ok) return;
      const v = (((((await r.json()).fields || {}).r || {}).arrayValue || {}).values || []).map(x => (((x.mapValue || {}).fields || {}).t || {}).stringValue || "");
      if (v.length <= C.r) return;
      v.slice(C.r).forEach(t => { if (t) C.log.push({t}); });
      // Ya contestó Retro Zone: el asistente no vuelve a hablar.
      C.modo = "persona";
      if (c.hidden) C.sinVer += v.length - C.r;
      C.r = v.length; C.act = Date.now(); guarda(); pinta();
    }catch(e){}
  }
  // Pregunta seguido solo mientras se está conversando; después se va espaciando para no gastar de más.
  function programa(ms){
    clearTimeout(reloj);
    if (!C.env || document.hidden) return;
    const hace = Date.now() - C.act, cada = hace < 18e4 ? (c.hidden ? 15e3 : 5e3) : hace < 18e5 ? 2e4 : hace < 864e5 ? 6e4 : 0;
    if (ms == null && !cada) return;
    reloj = setTimeout(async () => { await mira(); programa(); }, ms == null ? cada : ms);
  }
  document.addEventListener("visibilitychange", () => programa(0));
  addEventListener("pageshow", e => { if (e.persisted) programa(0); });

  // ---------- enviar ----------
  let pend = null;
  function falla(t, wa){
    er.textContent = t; er.hidden = false;
    if (wa){ const a = document.createElement("a"); a.textContent = "Escríbenos por WhatsApp"; a.target = "_blank"; a.rel = "noopener"; a.href = "https://wa.me/" + WA + "?text=" + encodeURIComponent("Hola Retro Zone! " + (C.cam ? "Sobre: " + C.cam + ". " : "") + (E.txt.value.trim() || C.motivo)); er.append(" ", a); }
  }
  f.addEventListener("submit", e => {
    e.preventDefault(); if ($(".en").disabled) return;
    er.hidden = true;
    if (C.modo === "datos"){
      const n = E.nombre.value.trim().replace(/\s+/g, " "), tel = E.tel.value.replace(/\D/g, "").slice(0, 15);
      if (!n){ falla("Escribe tu nombre."); E.nombre.focus(); return; }
      if (tel && tel.length < 10){ falla("Revisa tu celular, o déjalo vacío."); E.tel.focus(); return; }
      manda(resumen(), true, n, tel); return;
    }
    const txt = E.txt.value.trim(); if (!txt){ E.txt.focus(); return; }
    if (C.modo === "bot"){ if (escribe) return; E.txt.value = ""; asiste(txt); return; }
    manda(txt);
  });
  // Manda un mensaje a Retro Zone. paso = es el resumen del asistente (a quien escribe no se le muestra).
  async function manda(txt, paso, nombre = C.nombre, tel = C.tel){
    $(".en").disabled = true;
    if (!pend || pend.txt !== txt || pend.cam !== C.cam) pend = {id:azar(20), txt, cam:C.cam};
    const s = v => ({stringValue:v}), corte = new AbortController(), t = setTimeout(() => corte.abort(), 12000);
    try{
      const r = await fetch(FS + ":commit" + KEY, {method:"POST", signal:corte.signal, headers:{"Content-Type":"application/json"}, body:JSON.stringify({writes:[{
        update:{name:P + "/preguntas/" + pend.id, fields:{chat:s(C.id), txt:s(txt), cam:s(C.cam), nombre:s(nombre), tel:s(tel), estado:s("nueva")}},
        updateTransforms:[{fieldPath:"fecha", setToServerValue:"REQUEST_TIME"}], currentDocument:{exists:false}}]})});
      // 409: ya había entrado en el intento anterior.
      if (!r.ok && r.status !== 409) throw new Error(r.status);
      pend = null; C.nombre = nombre; C.tel = tel; C.act = Date.now(); C.env = 1; C.modo = "persona";
      if (paso) C.log.push({bot:1, t:"Listo, " + nombre.split(" ")[0] + ". Ya le pasé tu mensaje a Retro Zone. Si quieres agregar algo, escríbelo aquí 💜"}); else { C.log.push({yo:1, t:txt, cam:C.cam, persona:1}); E.txt.value = ""; }
      guarda(); pinta(); if (!c.hidden) E.txt.focus({preventScroll:true}); programa();
      // Aviso al celular de Retro Zone: sin datos de quien escribe.
      const compra = /^QUIERE COMPRAR/.test(txt);
      fetch("https://ntfy.sh/retrozone-ym7g56zsjwiy2t", {method:"POST", body:(compra ? "Alguien quiere comprar y espera que le escribas." : "Alguien te escribió en el chat de la página.") + " Respóndele en Retro Zone Control, en Pedidos.", headers:{"Title":compra ? "Quieren comprar" : "Nueva pregunta", "Tags":"speech_balloon", "Priority":"high"}}).catch(() => {});
      if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({path:"chat: " + (C.cam || "general"), title:"Pasó del asistente a una persona", event:true});
    }catch(err){ if (paso && C.nombre && C.modo === "bot"){ C.modo = "datos"; pinta(); E.nombre.value = C.nombre; E.tel.value = C.tel; } falla("No se pudo enviar. Intenta otra vez o", true); }
    clearTimeout(t); $(".en").disabled = false;
  }
  // Lo que se escribe aquí no mueve las fotos ni cierra el producto que está abierto detrás.
  c.addEventListener("keydown", e => {
    e.stopPropagation();
    if (e.key === "Escape") cierra();
    else if (e.key === "Enter" && !e.shiftKey && e.target === E.txt && matchMedia("(pointer:fine)").matches){ e.preventDefault(); f.requestSubmit(); }
  });
  $(".x").addEventListener("click", cierra);
  b.addEventListener("click", () => abre());
  document.addEventListener("click", e => { const q = e.target.closest("[data-chat]"); if (q){ e.preventDefault(); abre(q.dataset.chat); } });
  pinta(); programa(0);
})();
