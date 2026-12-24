// Lee la foto de una guía aquí mismo, en el teléfono: códigos de barras (ZXing) y letras (Tesseract). No manda nada a ningún lado.
(function () {
  var base = document.currentScript.src.replace(/[^/]*$/, ''), carga = {};
  function script(n) {
    return carga[n] = carga[n] || new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = base + n; s.onload = ok;
      s.onerror = function () { carga[n] = null; no(new Error('no cargó ' + n)); }; document.head.append(s);
    });
  }
  function lienzo(im, lado, giro) {
    var k = Math.min(1, lado / Math.max(im.width, im.height)), w = Math.round(im.width * k), h = Math.round(im.height * k);
    var c = document.createElement('canvas'), v = giro % 180 !== 0; c.width = v ? h : w; c.height = v ? w : h;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.translate(c.width / 2, c.height / 2); x.rotate(giro * Math.PI / 180); x.drawImage(im, -w / 2, -h / 2, w, h);
    return c;
  }
  function recorte(c, y, alto) {
    var r = document.createElement('canvas'); r.width = c.width; r.height = alto;
    r.getContext('2d', { willReadFrequently: true }).drawImage(c, 0, y, c.width, alto, 0, 0, c.width, alto); return r;
  }
  function codigos(im) {
    var Z = window.ZXing, h = new Map(), F = Z.BarcodeFormat, out = [];
    h.set(Z.DecodeHintType.TRY_HARDER, true);
    h.set(Z.DecodeHintType.POSSIBLE_FORMATS, [F.CODE_128, F.CODE_39, F.CODE_93, F.ITF, F.CODABAR, F.QR_CODE, F.DATA_MATRIX, F.PDF_417]);
    var lector = new Z.MultiFormatReader(); lector.setHints(h);
    function prueba(c) {
      try {
        var t = lector.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(c)))).getText();
        if (t && out.indexOf(t) < 0) out.push(t);
      } catch (e) { } finally { lector.reset(); }
    }
    [0, 90].forEach(function (g) {
      [1000, 1800].forEach(function (lado) {
        var c = lienzo(im, lado, g), paso = Math.round(c.height / 6);
        prueba(c);
        // Puede haber varios códigos en la hoja: se mira también por franjas.
        for (var y = 0; y + paso <= c.height; y += Math.round(paso / 2)) prueba(recorte(c, y, paso));
      });
    });
    return out;
  }
  var obrero = null;
  function letras(c) {
    obrero = obrero || script('tesseract.min.js').then(function () {
      return Tesseract.createWorker('spa', 1, { workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.wasm.js', langPath: base.replace(/\/$/, ''), workerBlobURL: false, cacheMethod: 'none' });
    }).catch(function (e) { obrero = null; throw e; });
    return obrero.then(function (o) { return o.recognize(c, { rotateAuto: true }); }).then(function (r) { return r.data; });
  }
  window.rzLeerGuiaYa = async function (bytes) {
    var url = URL.createObjectURL(new Blob([bytes])), im = new Image();
    try {
      await new Promise(function (ok, no) { im.onload = ok; im.onerror = function () { no(new Error('foto')); }; im.src = url; });
      var out = { codigos: [], texto: '' }, fallos = 0;
      try { await script('zxing.min.js'); out.codigos = codigos(im); } catch (e) { fallos++; }
      try {
        var d = await letras(lienzo(im, 2000, 0));
        // Foto acostada o al revés: se intenta girada y se queda con la que mejor se lee.
        if (d.confidence < 55) for (var g of [90, 270, 180]) { var o = await letras(lienzo(im, 2000, g)); if (o.confidence > d.confidence) d = o; if (d.confidence >= 65) break; }
        out.texto = d.text;
      } catch (e) { fallos++; }
      if (fallos === 2) throw new Error('lectores');
      return JSON.stringify(out);
    } finally { URL.revokeObjectURL(url); }
  };
})();
