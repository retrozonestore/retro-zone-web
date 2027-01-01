# Genera, desde el catálogo publicado en Firebase:
#   - una página por producto en /camaras/<nombre>/ (para que salgan en Google)
#   - sitemap.xml y robots.txt
#   - catalogo-meta.csv (para el catálogo de WhatsApp Business / Meta)
#   - las fotos que falten en /fotos
#   - fotos-chicas.json (fotos en miniatura que conviene volver a subir)
# Lo corre GitHub solo cada hora (.github/workflows/paginas.yml). Uso manual: python3 tools/paginas.py
import base64, csv, struct, html, json, os, re, shutil, unicodedata, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://retrozonestoree.com"
FS = "https://firestore.googleapis.com/v1/projects/retro-zone-store/databases/(default)/documents"
KEY = "AIzaSyCuSgJT5emwGKrw3pbL9bmO8u78Gw95T0E"


def get(path):
    with urllib.request.urlopen(f"{FS}/{path}?key={KEY}", timeout=30) as r:
        return json.load(r)


def slug(t):
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-") or "producto"


def money(n):
    return "$" + f"{int(n or 0):,}".replace(",", ".")


def e(x):
    return html.escape(str(x), quote=True)


def foto_local(path):
    """Se asegura de que la foto esté en /fotos (si no, la baja de Firebase). Devuelve True si existe."""
    dest = os.path.join(ROOT, path)
    if os.path.exists(dest):
        return True
    fid = os.path.splitext(os.path.basename(path))[0]
    # La foto grande; si no está, la miniatura (mejor que nada).
    for col, campo in (("fotos", "d"), ("thumbs", "t")):
        try:
            d = get(f"{col}/{fid}")["fields"][campo]["stringValue"]
            data = base64.b64decode(d.split(",", 1)[1])
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            open(dest, "wb").write(data)
            return True
        except Exception:
            pass
    return False


def medida(path):
    """Ancho y alto de una foto JPG (o None si no se puede leer)."""
    try:
        b = open(os.path.join(ROOT, path), "rb").read()
    except OSError:
        return None
    i = 2
    while i < len(b) - 9:
        if b[i] != 0xFF:
            i += 1
            continue
        m = b[i + 1]
        if m in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack(">HH", b[i + 5:i + 9])
            return w, h
        i += 2 + struct.unpack(">H", b[i + 2:i + 4])[0]
    return None


def nombre(c):
    return " ".join(x for x in [c.get("marca", ""), c.get("modelo", "")] if x).strip()


def es_acc(c):
    return c.get("tipo") in ("Accesorio",) or "accesorio" in (c.get("tipo") or "").lower()


def mensaje(c):
    return f"Hola Retro Zone! Me interesa: {nombre(c)} de {money(c.get('precio'))}. ¿Sigue disponible?"


PAGE = """<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<link rel="icon" type="image/png" href="/icon.png">
<meta property="og:type" content="product">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{ogtitle}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{img}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#2A1155">
<script type="application/ld+json">{ld}</script>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&amp;family=Oswald:wght@600&amp;display=swap">
<style>
:root{{color-scheme:light;--bg:light-dark(#fff,#120E1C);--ink:light-dark(#2A1155,#EEE9F7);--muted:light-dark(#5E577A,#A69FBA);--line:light-dark(#E7E2F2,#2E2645);--paper:light-dark(#F2EEFA,#1E1830)}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--ink);font:14px/1.6 "Instrument Sans",system-ui,-apple-system,"Segoe UI",sans-serif;text-transform:uppercase;letter-spacing:.015em}}.rzb,.rzc{{text-transform:none;letter-spacing:0}}
a{{color:inherit}}.bar{{background:#2A1155;color:#fff;text-align:center;padding:9px;font-size:12px;letter-spacing:.08em;text-transform:uppercase}}
header{{text-align:center;padding:18px;border-bottom:1px solid var(--line)}}header a{{text-decoration:none;font:600 27px/1 Oswald,"Instrument Sans",sans-serif;letter-spacing:.02em;text-transform:uppercase}}
main{{max-width:1100px;margin:0 auto;padding:24px 20px 60px;display:grid;gap:32px;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))}}
.fotos{{display:grid;gap:8px}}.fotos span{{display:block;overflow:hidden;background:#EFEFF0;isolation:isolate}}.fotos img{{display:block;width:100%;aspect-ratio:4/5;object-fit:contain;mix-blend-mode:multiply}}.fotos span:first-child img{{object-fit:cover;transform:scale(1.02)}}
.cap{{font-size:14px;font-weight:500;color:var(--muted)}}h1{{margin:4px 0 8px;font-size:clamp(30px,4vw,40px);font-weight:500;letter-spacing:-.035em;line-height:1.1}}
.pr{{font-size:22px;font-weight:500}}s{{color:var(--muted);font-weight:400;margin-right:8px}}
.btn{{display:flex;align-items:center;justify-content:center;min-height:50px;padding:0 20px;margin-top:10px;background:var(--ink);color:var(--bg);text-decoration:none;font-size:13px;letter-spacing:.04em;font-weight:500;border:1px solid var(--ink)}}
button.btn{{width:100%;font-family:inherit;text-transform:inherit;cursor:pointer}}.btn.o{{background:transparent;color:var(--ink)}}ul{{padding-left:20px}}.mut{{color:var(--muted);font-size:14px}}
footer{{text-align:center;padding:30px;border-top:1px solid var(--line);color:var(--muted);font-size:14px}}
</style>
</head>
<body>
<div class="bar">Envíos a toda Colombia · Despacho al día siguiente</div>
<header><a href="/">RETRO ZONE STORE</a></header>
<main>
<div class="fotos">{fotos}</div>
<div>
<span class="cap">{tipo}</span>
<h1>{nombre}</h1>
<div class="pr">{antes}{precio}</div>
<a class="btn" href="/?agregar={id}">Agregar al carrito</a>
<button class="btn o" type="button" data-chat="{nombre}">Preguntar por este producto</button>
<p class="mut">También puedes escribirnos por <a href="{wa}" target="_blank" rel="noopener">WhatsApp</a> o <a href="https://ig.me/m/retrozonestore_" target="_blank" rel="noopener">Instagram</a></p>
{caract}{incluye}
<p class="mut">{envio}</p>
<p><a href="/#camaras">Ver todas las cámaras y productos disponibles</a></p>
</div>
</main>
<footer>Retro Zone Store · Medellín, Colombia · <a href="/">retrozonestoree.com</a></footer>
<script src="/bot.js" defer></script>
<script src="/chat.js" defer></script>
</body>
</html>
"""


def pagina(c, url, fotos_ok):
    img = f"{SITE}/{fotos_ok[0]}" if fotos_ok else f"{SITE}/thumb.png"
    nom = nombre(c)
    caract = c.get("caract") or []
    desc = f"{nom} por {money(c.get('precio'))}. " + (", ".join(caract[:4]) + ". " if caract else "") + "Revisada y lista para usar. Envíos a toda Colombia."
    ld = {
        "@context": "https://schema.org", "@type": "Product", "name": nom, "image": [f"{SITE}/{p}" for p in fotos_ok] or [img],
        "description": desc, "sku": c["id"], "url": url,
        "offers": {"@type": "Offer", "price": int(c.get("precio") or 0), "priceCurrency": "COP", "availability": "https://schema.org/InStock",
                   "itemCondition": "https://schema.org/UsedCondition", "url": url, "seller": {"@type": "Organization", "name": "Retro Zone Store"}},
    }
    if c.get("marca"):
        ld["brand"] = {"@type": "Brand", "name": c["marca"]}
    return PAGE.format(
        title=e(f"{nom} · {money(c.get('precio'))} · Retro Zone Store"), desc=e(desc), url=e(url), ogtitle=e(f"{nom} · {money(c.get('precio'))}"),
        img=e(img), ld=json.dumps(ld, ensure_ascii=False).replace("</", "<\\/"),
        fotos="".join(f'<span><img src="/{e(p)}" alt="{e(nom)} foto {i + 1}" loading="{"eager" if i == 0 else "lazy"}"></span>' for i, p in enumerate(fotos_ok)),
        id=e(urllib.parse.quote(str(c["id"]))), tipo=e(c.get("tipo") or ""), nombre=e(nom),
        antes=f"<s>{money(c['antes'])}</s>" if (c.get("antes") or 0) > (c.get("precio") or 0) else "", precio=money(c.get("precio")),
        wa=e("https://wa.me/573002507850?text=" + urllib.parse.quote(mensaje(c))),
        caract=("<h2 class=\"cap\">Características</h2><ul>" + "".join(f"<li>{e(x)}</li>" for x in caract) + "</ul>") if caract else "",
        incluye=(f"<h2 class=\"cap\">Incluye</h2><p>{e(' · '.join(c['incluye']))}</p>") if c.get("incluye") else "",
        envio="Envío a toda Colombia, pagado por quien compra. Despachamos al día siguiente de tu compra." + ("" if es_acc(c) else " Puedes separarla con el 50%."),
    ), desc, img


def main():
    import urllib.parse  # noqa: F401  (usado en pagina)
    doc = get("publico/catalogo")["fields"]
    cams = json.loads(doc["json"]["stringValue"])["camaras"]
    out_dir = os.path.join(ROOT, "camaras")
    usados, urls, filas, chicas = set(), [], [], []
    nuevas = {}
    for c in cams:
        s = slug(nombre(c))
        if s in usados:
            s = f"{s}-{slug(c['id'])[:6]}"
        usados.add(s)
        url = f"{SITE}/camaras/{s}/"
        fotos_ok = [p for p in (c.get("fotos") or []) if foto_local(p)]
        for p in fotos_ok:
            m = medida(p)
            if m and max(m) < 600:
                chicas.append(os.path.splitext(os.path.basename(p))[0])
        html_txt, desc, img = pagina(c, url, fotos_ok)
        nuevas[s] = html_txt
        urls.append(url)
        filas.append({
            "id": c["id"], "title": nombre(c)[:150], "description": desc[:5000], "availability": "in stock", "condition": "used",
            "price": f"{int(c.get('precio') or 0)} COP", "link": url, "image_link": img, "brand": c.get("marca") or "Retro Zone",
            "additional_image_link": ",".join(f"{SITE}/{p}" for p in fotos_ok[1:10]),
        })
    # Escribe las páginas y borra las de productos que ya no están (vendidos).
    os.makedirs(out_dir, exist_ok=True)
    for s, t in nuevas.items():
        os.makedirs(os.path.join(out_dir, s), exist_ok=True)
        open(os.path.join(out_dir, s, "index.html"), "w", encoding="utf8").write(t)
    for s in os.listdir(out_dir):
        if s not in nuevas and os.path.isdir(os.path.join(out_dir, s)):
            shutil.rmtree(os.path.join(out_dir, s))
    # Mapa del sitio y robots.
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', f"<url><loc>{SITE}/</loc></url>", f"<url><loc>{SITE}/vende/</loc></url>"]
    sm += [f"<url><loc>{u}</loc></url>" for u in urls]
    sm.append("</urlset>")
    open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf8").write("\n".join(sm) + "\n")
    open(os.path.join(ROOT, "robots.txt"), "w", encoding="utf8").write(f"User-agent: *\nDisallow: /control/\nSitemap: {SITE}/sitemap.xml\n")
    # Archivo para el catálogo de Meta (WhatsApp Business / Instagram / Facebook).
    with open(os.path.join(ROOT, "catalogo-meta.csv"), "w", encoding="utf8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["id", "title", "description", "availability", "condition", "price", "link", "image_link", "brand", "additional_image_link"])
        w.writeheader()
        w.writerows(filas)
    # Fotos en miniatura (la app avisa para volver a subirlas).
    json.dump({"ids": sorted(set(chicas))}, open(os.path.join(ROOT, "fotos-chicas.json"), "w"))
    print(f"{len(cams)} productos · páginas en /camaras · sitemap.xml · catalogo-meta.csv")


if __name__ == "__main__":
    import urllib.parse
    main()
