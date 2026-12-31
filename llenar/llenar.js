// "Llenar guía": lee los datos que copió Retro Zone Control y los pone en la página de Coordinadora.
// Solo llena casillas. Nunca toca "Siguiente": la guía la revisa y la termina la persona.
// Los nombres de los datos salen de datosGuia() en app/lib/data/logic.dart. Aquí no hay ningún dato de clientas.
(() => {
  const URL_GUIAS = "https://envios.coordinadora.com/guias";
  if (location.hostname !== "envios.coordinadora.com") {
    if (/coordinadora\.com$/.test(location.hostname)) { location.href = URL_GUIAS; return; }
    alert("Abre primero la página de guías de Coordinadora y vuelve a tocar Llenar guía."); return;
  }
  document.getElementById("rz-llenar")?.remove();

  const espera = t => new Promise(r => setTimeout(r, t));
  const llano = x => String(x || "").toLowerCase().replace(/ñ/g, "\u0001").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\u0001/g, "ñ").replace(/[^a-z0-9ñ]+/g, " ").trim();
  const campo = n => document.querySelector(`form input[name="${n}"]`);
  const DEP = {amazonas:"AMA", antioquia:"ANT", arauca:"ARA", atlantico:"ATL", bolivar:"BOL", boyaca:"BOY", caldas:"CAL", caqueta:"CAQ", casanare:"CAS", cauca:"CAU", cesar:"CES", choco:"CHO", cordoba:"COR", cundinamarca:"CUN", bogota:"CUN", "bogota d c":"CUN", "bogota dc":"CUN", "distrito capital":"CUN", guainia:"GUA", guaviare:"GUV", huila:"HUI", "la guajira":"LAG", guajira:"LAG", magdalena:"MAG", meta:"MET", nariño:"NAR", narino:"NAR", "norte de santander":"NSTDER", "n de santander":"NSTDER", putumayo:"PUT", quindio:"QUI", risaralda:"RIS", "san andres":"SAIP", "san andres y providencia":"SAIP", santander:"STDER", sucre:"SUC", tolima:"TOL", "valle del cauca":"VCAU", valle:"VCAU", vaupes:"VAU", vichada:"VIC"};
  const ALIAS = {"bogota d c":"bogota", "bogota dc":"bogota", "santa fe de bogota":"bogota", "cartagena de indias":"cartagena", "santiago de cali":"cali", "san jose de cucuta":"cucuta", "guadalajara de buga":"buga", "san juan de pasto":"pasto"};

  function escribe(n, v) {
    const e = campo(n);
    if (!e || e.disabled) return false;
    e.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, String(v));
    e.dispatchEvent(new Event("input", {bubbles: true}));
    return true;
  }
  async function pon(n, v) {
    // Sin dato, la casilla se deja vacía: que no quede nada de la clienta anterior.
    if (v === "" || v == null) { if (campo(n)?.value) { escribe(n, ""); campo(n).blur(); } return false; }
    if (!escribe(n, v)) return false;
    campo(n).blur();
    await espera(60);
    const q = x => String(x).toLowerCase().replace(/[^\p{L}\d@]/gu, "");
    return q(campo(n).value) === q(v);
  }
  async function hasta(f, ms) {
    for (let t = 0; t < ms; t += 100) { const r = f(); if (r) return r; await espera(100); }
    return null;
  }
  async function ciudad(n, nombre, depto) {
    let c = llano(nombre); c = ALIAS[c] || c;
    const cod = DEP[llano(depto)] || "";
    if (!c) { escribe(n, ""); return false; }
    if (c === "san andres" && cod === "SAIP") c = "san andres isla";
    if (!escribe(n, c)) return false;
    campo(n).click();
    const lee = () => [...document.querySelectorAll(".MuiPopover-root li")].map(li => { const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(li.textContent.trim()); return {li, n: llano(m ? m[1] : li.textContent), d: m ? m[2] : ""}; });
    // La lista de ciudades tarda en bajar la primera vez.
    let l = [];
    for (let i = 0; i < 12 && !l.some(x => x.n === c); i++) { await espera(300); l = lee(); if (!l.length) { escribe(n, c); campo(n).click(); } }
    // Hay ciudades con el mismo nombre: solo se escoge si el departamento también cuadra.
    const ig = l.filter(x => x.n === c && (!cod || x.d === cod));
    const duda = !cod && l.some(x => x.n !== c && x.n.startsWith(c + " "));
    if (ig.length !== 1 || duda) { document.querySelector(".MuiPopover-root .MuiBackdrop-root")?.click(); await espera(300); escribe(n, ""); await espera(100); document.querySelector(".MuiPopover-root .MuiBackdrop-root")?.click(); return false; }
    ig[0].li.click();
    await espera(500);
    return /\)\s*$/.test(campo(n).value);
  }
  async function direccion(quien, d) {
    if (!d || !(d.via || d.otra)) {
      for (const k of ["via", "numero", "otraDireccion", "detalle"]) if (campo(k + quien)) await pon(k + quien, "");
      return false;
    }
    const ref = campo("detalle" + quien);
    if (!ref) return false;
    const caja = [...document.querySelectorAll('form [role="combobox"]')].filter(x => x.compareDocumentPosition(ref) & 4).pop();
    if (!caja) return false;
    caja.dispatchEvent(new MouseEvent("mousedown", {bubbles: true, button: 0}));
    const op = await hasta(() => [...document.querySelectorAll('[role="option"]')].find(o => llano(o.textContent) === llano(d.tipo)), 2000);
    if (!op) return false;
    op.click();
    await espera(500);
    const ok = d.otra ? await pon("otraDireccion" + quien, d.otra) : (await pon("via" + quien, d.via)) & (await pon("numero" + quien, d.numero));
    await pon("detalle" + quien, d.detalle);
    return !!ok;
  }

  async function llenar(d) {
    const mal = [], rev = async (txt, p) => { if (!(await p)) mal.push(txt); };
    if (!campo("nombreDestinatario")) {
      [...document.querySelectorAll("button")].find(b => /^crear gu/i.test(b.textContent.trim()))?.click();
      if (!(await hasta(() => campo("nombreDestinatario"), 8000))) return null;
      await espera(800);
    }
    const r = d.remitente || {};
    // Si ya hay un remitente escrito, se respeta.
    if (!campo("nombreRemitente").value.trim()) {
      await rev("tu nombre", pon("nombreRemitente", r.nombre));
      await rev("tu celular", pon("celularRemitente", r.celular));
      await rev("tu ciudad", ciudad("ciudadRemitente", r.ciudad, r.depto));
      await rev("tu dirección", direccion("Remitente", r.dir));
      await rev("tu correo", pon("correoRemitente", r.correo));
    }
    await rev("nombre de la clienta", pon("nombreDestinatario", d.nombre));
    await rev("cédula", pon("documentoDestinatario", d.cedula));
    await rev("celular", pon("celularDestinatario", d.celular));
    await rev("ciudad", ciudad("ciudadDestinatario", d.ciudad, d.depto));
    await rev("dirección", direccion("Destinatario", d.dir));
    await rev("correo", pon("correoDestinatario", d.correo));
    await rev("largo", pon("paquetes.0.largo", d.largo));
    await rev("alto", pon("paquetes.0.alto", d.alto));
    await rev("ancho", pon("paquetes.0.ancho", d.ancho));
    await rev("peso", pon("paquetes.0.peso", d.peso));
    await rev("valor declarado", pon("paquetes.0.valorDeclaradoUnitario", d.valor));
    await rev("contenido", pon("contenido", d.contenido));
    if (d.observaciones) await rev("observaciones", pon("observaciones", d.observaciones)); else await pon("observaciones", "");
    const p = document.querySelector(`form input[name="quienPagaEnvio"][value="${d.paga === "2" ? "2" : "1"}"]`);
    if (p && !p.checked) p.click();
    await espera(200);
    if (!p || !document.querySelector(`form input[name="quienPagaEnvio"][value="${d.paga === "2" ? "2" : "1"}"]`)?.checked) mal.push("quién paga");
    return mal;
  }

  // ---------- la cajita que sale abajo ----------
  const box = document.createElement("div");
  box.id = "rz-llenar";
  box.innerHTML = '<style>#rz-llenar{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));max-width:420px;margin:auto;z-index:2147483000;background:#fff;color:#2A1155;border:2px solid #4A1F9E;border-radius:18px;padding:16px;font:16px/1.4 -apple-system,system-ui,sans-serif;box-shadow:0 10px 40px #0005}#rz-llenar b{display:block;margin-right:36px}#rz-llenar p{margin:6px 0 12px}#rz-llenar button{font:inherit;cursor:pointer}#rz-llenar .ir{width:100%;min-height:48px;border:0;border-radius:99px;background:#4A1F9E;color:#fff;font-weight:700}#rz-llenar .ir:disabled{opacity:.6}#rz-llenar .x{position:absolute;top:6px;right:8px;width:40px;height:40px;border:0;background:none;color:#2A1155;font-size:22px}#rz-llenar textarea{width:100%;box-sizing:border-box;height:64px;margin-bottom:10px;font-size:16px;border:1px solid #bbb;border-radius:10px;padding:8px}</style><button class="x" type="button" aria-label="Cerrar">×</button><b>Retro Zone · Llenar guía</b><p role="status">Toca el botón. Si Safari muestra “Pegar”, tócalo también.</p><textarea hidden aria-label="Datos copiados" placeholder="Pega aquí los datos"></textarea><button class="ir" type="button">Pegar y llenar</button>';
  document.body.append(box);
  const txt = box.querySelector("p"), area = box.querySelector("textarea"), ir = box.querySelector(".ir");
  box.querySelector(".x").onclick = () => box.remove();
  const lee = t => { try { const d = JSON.parse(t); return d && d.retrozone === "guia" ? d : null; } catch (e) { return null; } };
  ir.onclick = async () => {
    let t = area.value;
    if (!t) { try { t = await navigator.clipboard.readText(); } catch (e) { t = ""; } }
    const d = lee(t);
    if (!d) {
      area.value = ""; area.hidden = false;
      txt.textContent = "No encontré los datos. En tu app toca “1. Copiar los datos”, vuelve aquí, pégalos en la casilla y toca el botón.";
      return;
    }
    ir.disabled = true; area.hidden = true; txt.textContent = "Llenando la guía de " + d.nombre + "…";
    let mal = null;
    try { mal = await llenar(d); } catch (e) { mal = null; }
    ir.disabled = false; area.value = ""; ir.textContent = "Llenar otra vez";
    txt.textContent = mal === null ? "No pude llenar el formulario. Toca “Crear Guía” en la página y prueba otra vez."
      : mal.length ? "Listo, pero estos los pones tú: " + mal.join(", ") + ". Revisa todo y toca Siguiente."
      : "Listo: guía de " + d.nombre + ". Paga " + (d.paga === "2" ? "la clienta" : "Retro Zone") + ". Revisa todo y toca Siguiente.";
  };
})();
