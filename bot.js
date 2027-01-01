// Asistente virtual del chat (gratis, sin inteligencia artificial). Lo usa chat.js.
// Reglas: solo muestra productos y precios del catálogo publicado; no promete descuentos, no aparta ni confirma pagos.
// Cuando alguien quiere comprar, pide hablar con una persona o pregunta algo que no está aquí, devuelve pasa:"…" y sigue Retro Zone.
// Para cambiar cómo habla, se cambian los textos de este archivo.
(() => {
  const llano = x => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9$.,]+/g, " ").trim();
  const nombre = c => ((c.marca || "") + " " + String(c.modelo || "").trim()).trim().replace(/[.\s]+$/, "");
  const el = c => (esAcc(c) ? "el " : "la ") + nombre(c), El = c => (esAcc(c) ? "El " : "La ") + nombre(c);
  // Dos iguales (mismo nombre y precio) se muestran una sola vez.
  const sinRepetir = l => l.filter((c, i) => l.findIndex(x => llano(nombre(x)) === llano(nombre(c)) && x.precio === c.precio) === i);
  const limpio = l => l.map(x => String(x).trim().replace(/[.\s]+$/, ""));
  const OTRAS = ["nikon", "olympus", "panasonic", "lumix", "casio", "pentax", "polaroid", "gopro", "leica", "hp", "nintendo", "playstation", "xbox"];
  // Cámaras que Retro Zone no maneja ni va a tener: se dice claro y se muestran otras.
  const NUNCA = [
    {re:/\bg ?7 ?x/, n:"Canon G7X", otras:c => /dualview|elph/i.test(c.modelo)},
    {re:/\bpi[xzcs]+ ?pro|\bfz ?(41|43|45|53|55)\b/, n:"Kodak PixPro", otras:c => c.marca === "Kodak"},
  ];
  const money = n => "$" + String(Math.round(n || 0)).replace(/\B(?=(\d{3})+$)/g, ".");
  const uno = (...l) => l[Math.floor(Math.random() * l.length)];
  const esAcc = c => c.tipo === "Accesorio", esCam = c => !["Accesorio", "Videojuego", "Consola"].includes(c.tipo);
  const MENU = ["Ver cámaras", "Ayúdame a escoger", "Envíos", "Formas de pago"], PERSONA = "Hablar con una persona";
  const quiero = c => c && esAcc(c) ? "Lo quiero" : "La quiero", deUna = c => ["¿Qué incluye?", "Características", "Envíos", quiero(c), PERSONA];
  // Palabras de los nombres que no sirven para reconocer un producto.
  const COMUN = new Set("de del la el y con para sd micro tarjeta tarjetas roja rojo gris plateada plateado negra negro azul blanca rosada is hs mini".split(" "));
  const USO = [["fiesta", /fiesta|rumba|noche|salir|amig/, "fiestas"], ["viajes", /viaj|paseo|vacacion|turis/, "viajes"], ["video", /video|grabar|vlog/, "video"], ["diario", /diari|dia a dia|todos los dias/, "el día a día"]];
  const ESTILO = [["retro", /retro|vintage|y2k|antigu|2000/, "bien retro"], ["nitida", /nitid|calidad|resolucion/, "más nítidas"]];

  const COLOR = /\b(roj|negr|blanc|azul|rosad|rosa\b|morad|lila|verde|amarill|dorad|naranja|gris|platead|cafe\b|color)/;
  const tieneColor = (c, k) => { const t = llano(c.modelo); return /gris|platead/.test(k) ? /gris|platead/.test(t) : t.includes(k); };
  // Modelos que escribió la persona y que no están en el catálogo.
  function falta(m, L, marca, tope){
    const hay = new Set(); L.forEach(c => { const t = llano(c.modelo).split(/[\s.,]+/); t.forEach((x, i) => { hay.add(x); hay.add(x + (t[i + 1] || "")); }); });
    return m.split(/[\s.,$]+/).some((x, i, w) => !hay.has(x) && !hay.has((w[i - 1] || "") + x) && x !== "y2k" && !/^\d+(mp|k|gb|x|s)$/.test(x) && (/^[a-z]+\d+[a-z]*$/.test(x) || (marca && !tope && /^\d{2,4}[a-z]*$/.test(x) && !/megap|\bmp\b/.test(m))));
  }

  function plata(m, pedida){
    if (!pedida && !/hasta|menos de|maximo|presupuesto|tengo|\bmil\b|\d\s?k\b|lucas|\$|\d[.,]\d{3}|alrededor|por unos/.test(m) && !/^\d+$/.test(m)) return 0;
    const v = [...m.matchAll(/(?<![a-z0-9])(\d{1,3}(?:[.,]\d{3})+|\d{2,7})(?![a-z]*\d)/g)].map(x => { const n = Number(x[1].replace(/[.,]/g, "")); return n < 1000 ? n * 1000 : n; }).filter(n => n >= 15000 && n <= 9e6);
    return v.length ? Math.max(...v) : 0;
  }
  function hallar(m, L){
    const w = m.split(/[\s.,$]+/).filter(Boolean), pares = new Set(w.concat(w.slice(1).map((x, i) => w[i] + x)));
    let mejor = 0, l = [];
    L.forEach(c => {
      const t = llano(c.modelo).split(/[\s.,]+/).filter(x => x && !COMUN.has(x)), marca = c.marca && pares.has(llano(c.marca));
      let s = 0, fuerte = false;
      t.forEach(x => { if (!pares.has(x) || x.length < 2) return; if (/^\d+$/.test(x)) s += 2; else { s += /\d/.test(x) ? 3 : 1; fuerte = true; } });
      if (!s || !(fuerte || marca)) return;
      if (marca) s += 1;
      // El color solo desempata.
      llano(c.modelo).split(/[\s.,]+/).forEach(x => { if (/^(roj|gris|platead|negr|azul|blanc|rosad)/.test(x) && w.some(y => y.slice(0, 4) === x.slice(0, 4))) s += .5; });
      if (s > mejor){ mejor = s; l = [c]; } else if (s === mejor) l.push(c);
    });
    return sinRepetir(l);
  }
  const filtra = (L, f) => sinRepetir(L.filter(c => (f.acc ? esAcc(c) : esCam(c)) && (!f.marca || c.marca === f.marca) && (!f.tope || c.precio <= f.tope) && (!f.uso || ((c.test || {}).uso || []).includes(f.uso)) && (!f.estilo || (c.test || {}).estilo === f.estilo) && (!f.inst || /instant/i.test(c.tipo) || /instax|polaroid/i.test(c.modelo)) && (!f.selfie || /selfie|frontal|dualview|doble pantalla/i.test(c.modelo + " " + (c.caract || []).join(" ")))).sort((a, b) => a.precio - b.precio));
  const describe = f => [f.selfie && "para selfies",f.marca && "marca " + f.marca, f.uso && "para " + USO.find(x => x[0] === f.uso)[2], f.estilo && ESTILO.find(x => x[0] === f.estilo)[2], f.tope && "hasta " + money(f.tope)].filter(Boolean).join(", ");

  // msg: lo que escribió · L: catálogo · st: lo que el asistente recuerda {f, id, pide, no}
  // Devuelve {t, prods, ops, pasa}. pasa = motivo para llamar a una persona.
  function responde(msg, L, st){
    const m = llano(msg), es = re => re.test(m), pide = st.pide; st.pide = "";
    st.f = st.f || {};
    const act = () => L.find(c => c.id === st.id), pasa = (motivo, t) => { st.no = 0; return {t, pasa:motivo}; };
    const dice = (t, ops, prods) => { st.no = 0; return {t, ops, prods}; };
    const halla = hallar(m, L); if (halla.length === 1) st.id = halla[0].id;
    const c = act(), yaEsta = halla.length === 1 || (c && !halla.length);

    const nunca = NUNCA.find(x => es(x.re) && !L.some(y => x.re.test(llano(y.modelo))));
    if (nunca){ st.id = ""; st.f = {}; return dice("La " + nunca.n + " no la manejamos. Solo tenemos las que están en la página. ¿Ya viste las disponibles? Mira estas:", ["Ayúdame a escoger", "Ver cámaras", PERSONA], sinRepetir(L.filter(nunca.otras)).sort((a, b) => a.precio - b.precio).slice(0, 4)); }

    // ---- un color o un modelo que no hay: se dice y se muestran las disponibles aquí mismo ----
    const col = (m.match(COLOR) || [])[1], laMarca = [...new Set(L.map(x => x.marca).filter(Boolean))].find(x => m.split(" ").includes(llano(x)));
    const noEsta = (t, l) => { st.f = laMarca && l.length ? {marca:laMarca} : {}; st.pag = 0; const v = l.length ? l : filtra(L, {}); return dice(t, (v.length > 4 ? ["Ver más"] : []).concat("Ayúdame a escoger", PERSONA), v.slice(0, 4)); };
    if (col && !/tarjeta|memoria|lector/.test(m)){
      if (halla.length === 1 && !tieneColor(halla[0], col)) return dice(El(halla[0]) + " solo la tenemos en el color que ves en la foto 📷 Vale " + money(halla[0].precio) + ", sin el envío. ¿Te gusta así?", deUna(halla[0]), halla);
      if (halla.length > 1 && !halla.some(x => tieneColor(x, col))) return dice("De esa solo tenemos estas, en los colores que ves aquí. ¿Cuál te gusta?", [PERSONA], halla.slice(0, 4));
      if (!halla.length){
        if (c && !laMarca && !es(/camaras|alguna|\buna\b/)) return dice(El(c) + " solo la tenemos en el color que ves en la foto 📷 ¿Te gusta así?", deUna(c), [c]);
        const l = filtra(L, {marca:laMarca}), si = l.filter(x => tieneColor(x, col));
        if (si.length) return dice("¡Sí! Mira 📷 Solo tenemos las que están en la página, en los colores que ves en las fotos.", ["Ver cámaras", PERSONA], si.slice(0, 4));
        return noEsta("Solo tenemos las que están en la página, en los colores que ves en las fotos. ¿Ya viste las disponibles? Mira:", l);
      }
    }
    if (halla.length !== 1 && falta(m, L, laMarca, plata(m))) return noEsta("Esa no la tenemos. Solo tenemos las que están en la página, en los colores que ves en las fotos. ¿Ya viste las disponibles? Mira:", filtra(L, {marca:laMarca}));

    // ---- lo que siempre ve una persona ----
    if (es(/hablar con|una persona|asesor|humano|alguien real|con ustedes|con la duena/)) return pasa("Quiere hablar con una persona", uno("¡Claro!", "Con gusto.") + " Te paso con una persona de Retro Zone.");
    if (es(/vender (mi|una|la mia|unas)|te vendo|compran camaras|me la compran|parte de pago/)) return {t:"¡Sí compramos cámaras! También las recibimos como parte de pago. Cuéntanos cómo es la tuya en este formulario y te escribimos con una oferta.", enlace:["Vender mi cámara", "vende/"], ops:[PERSONA]};
    if (es(/descuento|rebaja|ultimo precio|menos(ito)?$|negociable|promocion|mas barat[ao] (la|el|me)|\bdej(a|as|an|arias|ame|amela|amelo)\b.* en /)) return pasa("Pregunta por un descuento" + (c ? " de " + el(c) : ""), "Los precios que ves son los de la página, y yo no puedo cambiarlos 🙈 Eso te lo responde una persona de Retro Zone.");
    if (es(/garantia|devol|reembols|cambio|danad|reclam|no (me )?(prende|funciona|llego)|factura|problema/)) return pasa("Pregunta: " + msg, "Eso es mejor que te lo responda una persona, para no decirte algo que no es.");
    if (es(/mas fotos|foto real|fotos reales|video de la|detalle(s)? (de uso|esteti)|rayon|en que estado|que estado|como esta de/)) return pasa("Quiere ver más fotos o saber el estado" + (c ? " de " + el(c) : ""), "Las fotos de la página son las que tengo. Para más fotos o detalles de cómo está, te paso con una persona.");

    // ---- comprar ----
    if (es(/\b(la|lo|esa|ese|esta|este) (quiero|compro|llevo)\b|me (la|lo) llevo|quiero (comprar|llevar|pedir|separar|apartar|la|el|lo|esa|ese|esta|este)\b|quisiera (comprar|la|el)|(separar|apartar)(la|lo|mela|melo)|como (la|lo) compro/)){
      if (c && yaEsta && !/^(quiero )?(comprar|ver) (una|unas) /.test(m)) return pasa("QUIERE COMPRAR: " + nombre(c) + " · " + money(c.precio), uno("¡Buena elección! 💜", "¡Qué buena elección! 💜") + " Le aviso a Retro Zone que quieres " + el(c) + " de " + money(c.precio) + ", para confirmarte que sigue disponible y ayudarte con el pago.");
      if (halla.length > 1) return dice("¡Genial! ¿Cuál de estas quieres?", [PERSONA], halla.slice(0, 4));
    }
    // ---- preguntas comunes ----
    if (es(/contra ?entrega|pago (al|cuando) (recib|lleg)/)) return dice("No manejamos contraentrega. Puedes pagar por transferencia, con tarjeta o con plan separe, y te enviamos la cámara asegurada.", ["Formas de pago", "Plan separe", PERSONA]);
    if (es(/separe|a cuotas|abono|apartar|mitad/)) return dice("Con el plan separe apartas tu cámara con el 50%" + (c && esCam(c) ? " (" + money(c.precio / 2) + " para " + el(c) + ")" : "") + " por transferencia y pagas el resto en máximo una semana. La enviamos cuando completes el pago. Ojo: si decides no continuar, el abono no es reembolsable.", c ? [quiero(c), "Envíos", PERSONA] : ["Ver cámaras", PERSONA]);
    if (es(/rastre|mi pedido|numero de guia|donde va/)) return {t:"Con tu número de guía puedes ver por dónde va tu pedido. Si todavía no lo tienes, te paso con una persona.", enlace:["Rastrear mi envío", "#rastrea"], ops:[PERSONA]};
    if (es(/envi[oa]|domicilio|demora|cuanto tarda|cuando llega|despach|coordinadora|llega a/)) return dice("Enviamos a toda Colombia por Coordinadora, con la cámara asegurada 📦 Despachamos al día siguiente de tu compra, y si alcanzamos, el mismo día. El envío lo paga quien compra y el valor depende de tu ciudad: te lo confirma una persona antes de pagar.", c ? ["Formas de pago", quiero(c), PERSONA] : ["Formas de pago", "Ver cámaras", PERSONA]);
    if (es(/\bpag(o|os|ar|an|as)\b|tarjetas? (de )?(credito|debito)|aceptan|nequi|daviplata|\bpse\b|transferencia|bancolombia|bre ?b/)) return dice("Puedes pagar así:\n• Transferencia por Bre-B o Bancolombia\n• Tarjeta, con un link seguro de Bold o Wompi\n• Plan separe, con el 50%" + (c && c.pago ? "\n\n" + El(c) + " también se puede pagar en línea desde el carrito." : ""), c ? ["Plan separe", quiero(c), PERSONA] : ["Plan separe", "Ver cámaras", PERSONA]);
    if (es(/donde (estan|quedan|es)|ubicad|direccion|tienda fisica|medellin|en persona|recoger/)) return dice("Somos de Medellín y enviamos a toda Colombia. Si quieres que nos encontremos en persona, te paso con alguien de Retro Zone para cuadrarlo.", ["Envíos", "Ver cámaras", PERSONA]);

    // ---- sobre un producto ----
    if (c && yaEsta){
      if (es(/incluye|trae|viene con|cargador|bateria|memoria|cable|estuche/)) return dice((c.incluye || []).length ? El(c) + " incluye: " + limpio(c.incluye).join(", ").toLowerCase() + "." : "No tengo anotado qué incluye " + el(c) + ". Te lo confirma una persona.", ["Características", "Envíos", quiero(c), PERSONA]);
      if (es(/caracter|especific|megap|zoom|\bmp\b|como es|ficha|que tiene|pantalla|flash|sensor|cuentame/)) return dice((c.caract || []).length ? "Esto tiene " + el(c) + ":\n" + c.caract.slice(0, 7).map(x => "• " + x).join("\n") : "No tengo la ficha de " + el(c) + ". Te la pasa una persona.", ["¿Qué incluye?", "Envíos", quiero(c), PERSONA]);
      if (!halla.length && es(/disponible|precio|cuanto (vale|cuesta|es)|valor|cuesta/)) return dice(El(c) + " aparece disponible en la página y vale " + money(c.precio) + ", sin el envío.", deUna(c));
    }
    if (halla.length === 1) return dice(uno("¡Sí, la tenemos! 📷", "¡Esa sí está! 📷").replace(esAcc(halla[0]) ? /la tenemos|Esa/ : /$^/, x => x === "Esa" ? "Ese" : "lo tenemos") + " Vale " + money(halla[0].precio) + ", sin el envío. ¿Qué quieres saber?", deUna(halla[0]), halla);
    if (halla.length > 1) return dice("Tenemos estas. ¿Cuál te llama la atención?", [PERSONA], halla.slice(0, 4));

    if (es(/precio|cuanto (vale|cuesta|es)|incluye|trae\b|viene con|caracter|disponible/) && !es(/camaras|todas/)) return dice("¿De cuál me preguntas? Escríbeme el modelo o míralas aquí.", ["Ver cámaras", PERSONA]);

    // ---- recomendar ----
    if (es(/ayuda|escoger|recomiend|cual (me|es|compro)|no se cual|aconsej/) && !USO.some(u => u[1].test(m))){ st.f = {}; st.pide = "uso"; return dice("¡De una! ¿Para qué la quieres más?", ["Fiestas", "Viajes", "Día a día", "Video"]); }
    const marca = laMarca;
    const uso = USO.find(x => x[1].test(m)), est = ESTILO.find(x => x[1].test(m)), tope = plata(m, pide === "tope"), inst = /instant|polaroid|instax|imprim/.test(m), selfie = /selfi|doble pantalla|pantalla adelante/.test(m), otra = OTRAS.find(x => m.split(" ").includes(x)), acc = /accesorio|lector|memoria|cargador|estuche/.test(m);
    const libre = pide === "tope" && es(/no import|cualquier|lo que sea|sin limite|no tengo|ver todas/), todas = es(/camara|catalogo|producto|que (tienen|tienes|hay|venden)|mostrar|muestra|ver (todo|mas)|barat|economic|opciones/);
    if (marca || otra || selfie || uso || est || tope || inst || acc || libre || todas){
      if (/ver (todo|camaras)|catalogo/.test(m) || inst || acc || otra || selfie) st.f = {};
      const g = st.f; if (marca) g.marca = marca; if (uso) g.uso = uso[0]; if (est) g.estilo = est[0]; if (tope) g.tope = tope; if (inst) g.inst = 1; if (selfie) g.selfie = 1; if (acc) g.acc = 1;
      let l = filtra(L, g), t = "";
      const q = describe(g);
      if (!l.length){
        l = filtra(L, {...g, estilo:"", uso:""});
        if (!l.length && marca){ st.f = {marca}; l = filtra(L, st.f); }
        if (!l.length){ st.f = {}; l = filtra(L, {}).slice(0, 3); t = "Hoy no tengo " + (g.acc ? "ese accesorio" : "cámaras" + (q ? " " + q : " así")) + ". " + (l.length ? "Estas son las más económicas que hay:" : ""); return dice(t, ["Ver cámaras", PERSONA], l); }
        t = "Justo con todo eso no tengo, pero estas se acercan:";
      } else t = g.acc ? "Esto es lo que tenemos en accesorios:" : q ? uno("Mira estas ", "Te pueden gustar estas ") + q + ":" : "Estas son algunas de las que tenemos hoy:";
      // Pidió una marca o un modelo que no está en el catálogo.
      if (otra) t = "Hoy no tengo " + otra[0].toUpperCase() + otra.slice(1) + ". Solo tenemos las que están en la página. ¿Ya viste las disponibles? Mira:";

      const pagina = es(/ver mas/) ? (st.pag = (st.pag || 0) + 1) : (st.pag = 0), va = l.slice(pagina * 4, pagina * 4 + 4);
      if (!va.length){ st.pag = 0; return dice("Esas son todas las que tengo así. ¿Te ayudo a escoger?", ["Ayúdame a escoger", "Ver cámaras", PERSONA]); }
      const ops = []; if (l.length > (pagina + 1) * 4) ops.push("Ver más");
      if (!g.tope && !g.acc && !libre && l.length > 2){ st.pide = "tope"; ops.push("Hasta $350.000", "Hasta $450.000"); return {...dice(t, ops.concat(PERSONA), va), luego:"¿Tienes un presupuesto en mente?"}; }
      return dice(t, ops.concat("Ver cámaras", PERSONA), va);
    }
    // ---- cortesías ----
    if (es(/graci|vale|listo|perfecto|super|ok/) && m.length < 30) return dice(uno("¡Con gusto! 💜 Aquí estoy si necesitas algo más.", "¡A ti! 💜 ¿Te ayudo con algo más?"), ["Ver cámaras", PERSONA]);
    if (es(/^(hola|holi|buen|hey|ola|que tal|saludos)/) && m.length < 40) return dice(uno("¡Hola! 👋 ¿Qué estás buscando?", "¡Hola! 👋 Cuéntame, ¿qué buscas?"), MENU.concat(PERSONA));
    if (es(/eres (un )?(bot|robot|real|humano|persona)|con quien hablo|inteligencia/)) return dice("Soy el asistente virtual de Retro Zone 🤖 Te muestro cámaras y respondo lo básico. Para lo demás te paso con una persona.", MENU.concat(PERSONA));
    st.no = (st.no || 0) + 1;
    if (st.no > 1) return {t:"Eso no lo sé responder bien. ¿Te paso con una persona?", ops:[PERSONA, "Ver cámaras"], duda:1};
    return {t:uno("Creo que no te entendí bien 🙈", "Mmm, esa no la entendí 🙈") + " ¿Me lo dices de otra forma, o escoges una de estas?", ops:MENU.concat(PERSONA), duda:1};
  }
  const saludo = c => c ? {t:"¡Hola! 👋 Soy el asistente virtual de Retro Zone. ¿Qué quieres saber de " + el(c) + "?", ops:deUna(c)} : {t:"¡Hola! 👋 Soy el asistente virtual de Retro Zone. Te ayudo a encontrar tu cámara. ¿Qué buscas?", ops:MENU.concat(PERSONA)};
  // Al tocar un producto: fotos y detalles ahí mismo, en el chat.
  const ficha = (c, st) => { st.id = c.id; st.no = 0; st.pide = ""; return {t:El(c) + " · " + money(c.precio) + ", sin el envío" + ((c.caract || []).length ? "\n" + c.caract.slice(0, 6).map(x => "• " + x).join("\n") : "") + ((c.incluye || []).length ? "\n\nIncluye: " + limpio(c.incluye).join(", ").toLowerCase() + "." : ""), fotos:c.id, ops:["Envíos", "Formas de pago", quiero(c), PERSONA]}; };
  const api = {ficha, responde, saludo, nombre, money};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.rzBot = api;
})();
