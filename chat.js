// Chat de la tienda: la burbuja de la esquina. Quien pregunta nunca sale de la página.
// Cada mensaje entra a "preguntas" en Firebase (desde aquí solo se puede crear, no leer) y sale en Retro Zone Control.
// La respuesta se lee en chats/<código>: el código es largo, al azar y solo lo tiene el aparato de quien preguntó.
// Uso: un botón con data-chat="Nombre de la cámara" abre el chat hablando de esa cámara.
(() => {
  const P = "projects/retro-zone-store/databases/(default)/documents", FS = "https://firestore.googleapis.com/v1/" + P, KEY = "?key=AIzaSyCuSgJT5emwGKrw3pbL9bmO8u78Gw95T0E";
  const WA = "573002507850", GUARDA = "rz-chat";
  const azar = n => { const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", o = []; while (o.length < n) for (const x of crypto.getRandomValues(new Uint8Array(n))) if (x < 228 && o.length < n) o.push(a[x % 57]); return o.join(""); };
  const nuevo = () => ({id:azar(32), nombre:"", tel:"", cam:"", log:[], r:0, sinVer:0, act:0});
  let C = nuevo();
  try{ const d = JSON.parse(localStorage.getItem(GUARDA) || "null"); if (d && /^[A-Za-z0-9]{32}$/.test(d.id) && Array.isArray(d.log)) C = Object.assign(C, d); }catch(e){}
  const guarda = () => { C.log = C.log.slice(-80); try{ localStorage.setItem(GUARDA, JSON.stringify(C)); }catch(e){} };

  const css = document.createElement("style");
  css.textContent = `
  .rzb,.rzc{--b:light-dark(#FFFFFF,#1C1729);--i:light-dark(#2A1155,#EEE9F7);--m:light-dark(#5E577A,#A69FBA);--l:light-dark(#DDD6EC,#3A3152);--p:light-dark(#F2EEFA,#2A2340);--a:#4A1F9E;box-sizing:border-box;font:16px/1.45 "Inter Tight",system-ui,-apple-system,"Segoe UI",sans-serif}
  .rzc *{box-sizing:border-box}
  .rzb{position:fixed;right:max(16px,env(safe-area-inset-right,0px));bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:30;width:60px;height:60px;padding:0;border:0;border-radius:50%;background:var(--a);color:#fff;display:grid;place-items:center;cursor:pointer;box-shadow:0 6px 22px rgba(0,0,0,.28)}
  .rzb:hover{background:#3B1782}
  .rzb svg{width:30px;height:30px}
  .rzb b{position:absolute;top:-3px;right:-3px;min-width:23px;height:23px;padding:0 6px;border-radius:12px;background:#B3263A;color:#fff;font-size:13px;line-height:23px;text-align:center}
  body:has(.cbar) .rzb{bottom:calc(88px + env(safe-area-inset-bottom,0px))}
  .rzc{position:fixed;z-index:60;right:max(16px,env(safe-area-inset-right,0px));bottom:calc(16px + env(safe-area-inset-bottom,0px));width:380px;height:min(560px,calc(100dvh - 32px));display:flex;flex-direction:column;background:var(--b);color:var(--i);border:1px solid var(--l);border-radius:20px;overflow:hidden;box-shadow:0 14px 50px rgba(0,0,0,.3)}
  .rzc[hidden],.rzb[hidden],.rzc [hidden]{display:none!important}
  @media(max-width:600px){.rzc{left:0;right:0;bottom:0;width:auto;height:min(560px,86dvh);border-radius:20px 20px 0 0;padding-bottom:env(safe-area-inset-bottom,0px)}}
  .rzc header{all:unset;display:flex;align-items:center;gap:12px;padding:14px 8px 14px 18px;background:#2A1155;color:#fff}
  .rzc header div{flex:1;min-width:0}
  .rzc header strong{display:block;font-weight:600}
  .rzc header small{display:block;font-size:13px;color:#D9D2F0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .rzc .x{width:44px;height:44px;border:0;background:none;color:#fff;font-size:24px;line-height:1;cursor:pointer}
  .rzc .ms{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}
  .rzc .ms p{margin:0;max-width:84%;padding:9px 13px;border-radius:16px;white-space:pre-wrap;overflow-wrap:anywhere;background:var(--p);align-self:flex-start}
  .rzc .ms p.yo{align-self:flex-end;background:var(--a);color:#fff}
  .rzc .ms span{align-self:center;font-size:13px;color:var(--m);text-align:center}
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
  c.innerHTML = '<header><div><strong>Retro Zone</strong><small></small></div><button class="x" type="button" aria-label="Cerrar chat">×</button></header><div class="ms" aria-live="polite"></div><form novalidate><div class="dos"><input name="nombre" autocomplete="name" maxlength="60" placeholder="Tu nombre" aria-label="Tu nombre"><input name="tel" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" placeholder="Celular (opcional)" aria-label="Tu celular, opcional"></div><div class="fila"><textarea name="txt" rows="1" maxlength="1000" placeholder="Escribe tu pregunta" aria-label="Tu pregunta"></textarea><button class="en">Enviar</button></div><p class="er" role="alert" hidden></p></form>';
  document.body.append(b, c);
  const $ = s => c.querySelector(s), ms = $(".ms"), f = $("form"), er = $(".er"), num = b.querySelector("b");
  const E = f.elements;

  function pinta(){
    ms.textContent = "";
    const pon = (tag, t, cl) => { const e = document.createElement(tag); e.textContent = t; if (cl) e.className = cl; ms.append(e); };
    pon("p", C.cam ? "¡Hola! 👋 ¿Qué quieres saber de la " + C.cam + "?" : "¡Hola! 👋 ¿En qué te ayudamos?");
    let cam = C.log.length && C.log[0].cam === C.cam ? C.cam : "";
    C.log.forEach(m => { if (m.cam && m.cam !== cam){ cam = m.cam; pon("span", "Sobre: " + cam); } pon("p", m.t, m.yo ? "yo" : ""); });
    const u = C.log[C.log.length - 1];
    if (u && u.yo) pon("span", C.tel ? "Mensaje enviado. Te respondemos por aquí. Si te vas, te escribimos al celular." : "Mensaje enviado. Te respondemos por aquí: deja esta página abierta o vuelve más tarde.");
    $("small").textContent = C.cam ? "Sobre: " + C.cam : "Te respondemos personalmente";
    $(".dos").hidden = !!C.nombre;
    num.hidden = !C.sinVer; num.textContent = C.sinVer;
    b.setAttribute("aria-label", C.sinVer ? "Abrir chat, " + C.sinVer + " sin leer" : "Abrir chat");
    ms.scrollTop = ms.scrollHeight;
  }
  let antes = null;
  function abre(cam){
    antes = document.activeElement; if (cam) C.cam = cam.slice(0, 110);
    C.sinVer = 0; c.hidden = false; b.hidden = true; er.hidden = true; guarda(); pinta(); (C.nombre ? E.txt : E.nombre).focus({preventScroll:true}); programa(0);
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
      if (c.hidden) C.sinVer += v.length - C.r;
      C.r = v.length; C.act = Date.now(); guarda(); pinta();
    }catch(e){}
  }
  // Pregunta seguido solo mientras se está conversando; después se va espaciando para no gastar de más.
  function programa(ms){
    clearTimeout(reloj);
    if (!C.log.length || document.hidden) return;
    const hace = Date.now() - C.act, cada = hace < 18e4 ? (c.hidden ? 15e3 : 5e3) : hace < 18e5 ? 3e4 : 0;
    if (ms == null && !cada) return;
    reloj = setTimeout(async () => { await mira(); programa(); }, ms == null ? cada : ms);
  }
  document.addEventListener("visibilitychange", () => programa(0));

  // ---------- enviar ----------
  let pend = null;
  function falla(t, wa){
    er.textContent = t; er.hidden = false;
    if (wa){ const a = document.createElement("a"); a.textContent = "Escríbenos por WhatsApp"; a.target = "_blank"; a.rel = "noopener"; a.href = "https://wa.me/" + WA + "?text=" + encodeURIComponent("Hola Retro Zone! " + (C.cam ? "Sobre la " + C.cam + ": " : "") + E.txt.value.trim()); er.append(" ", a); }
  }
  f.addEventListener("submit", async e => {
    e.preventDefault(); if ($(".en").disabled) return;
    const txt = E.txt.value.trim(), nombre = C.nombre || E.nombre.value.trim().replace(/\s+/g, " "), tel = C.nombre ? C.tel : E.tel.value.replace(/\D/g, "").slice(0, 15);
    if (!nombre){ falla("Escribe tu nombre."); E.nombre.focus(); return; }
    if (tel && tel.length < 10){ falla("Revisa tu celular, o déjalo vacío."); E.tel.focus(); return; }
    if (!txt){ falla("Escribe tu pregunta."); E.txt.focus(); return; }
    er.hidden = true; $(".en").disabled = true;
    if (!pend || pend.txt !== txt || pend.cam !== C.cam) pend = {id:azar(20), txt, cam:C.cam};
    const s = v => ({stringValue:v}), corte = new AbortController(), t = setTimeout(() => corte.abort(), 12000);
    try{
      const r = await fetch(FS + ":commit" + KEY, {method:"POST", signal:corte.signal, headers:{"Content-Type":"application/json"}, body:JSON.stringify({writes:[{
        update:{name:P + "/preguntas/" + pend.id, fields:{chat:s(C.id), txt:s(txt), cam:s(C.cam), nombre:s(nombre), tel:s(tel), estado:s("nueva")}},
        updateTransforms:[{fieldPath:"fecha", setToServerValue:"REQUEST_TIME"}], currentDocument:{exists:false}}]})});
      // 409: ya había entrado en el intento anterior.
      if (!r.ok && r.status !== 409) throw new Error(r.status);
      pend = null; C.nombre = nombre; C.tel = tel; C.act = Date.now(); C.log.push({yo:1, t:txt, cam:C.cam}); E.txt.value = ""; guarda(); pinta(); E.txt.focus({preventScroll:true}); programa();
      // Aviso al celular de Retro Zone: sin datos de quien escribe.
      fetch("https://ntfy.sh/retrozone-ym7g56zsjwiy2t", {method:"POST", body:"Alguien preguntó algo en la página. Respóndele en Retro Zone Control, en Pedidos.", headers:{"Title":"Nueva pregunta", "Tags":"speech_balloon", "Priority":"high"}}).catch(() => {});
      if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({path:"chat: " + (C.cam || "general"), title:"Preguntó en el chat", event:true});
    }catch(err){ falla("No se pudo enviar. Intenta otra vez o", true); }
    clearTimeout(t); $(".en").disabled = false;
  });
  // Lo que se escribe aquí no mueve las fotos ni cierra el producto que está abierto detrás.
  c.addEventListener("keydown", e => {
    e.stopPropagation();
    if (e.key === "Escape") cierra();
    else if (e.key === "Enter" && !e.shiftKey && e.target === E.txt && matchMedia("(pointer:fine)").matches){ e.preventDefault(); f.requestSubmit(); }
  });
  $(".x").addEventListener("click", cierra);
  b.addEventListener("click", () => { if (!C.log.length) C.cam = ""; abre(); });
  document.addEventListener("click", e => { const q = e.target.closest("[data-chat]"); if (q){ e.preventDefault(); abre(q.dataset.chat); } });
  pinta(); programa(0);
})();
