# Uso: python3 tools/sync.py <items.jsonl> <AAAA-MM-DD>
# items.jsonl = db_list del inventario (colección "items"), un documento JSON por línea.
# Reemplaza el bloque catalogo-data de index.html y lista las fotos que hay que descargar.
import json,re,sys,os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
items=[]
for ln in open(sys.argv[1],encoding='utf8'):
    ln=ln.strip()
    if ln.startswith('{'):
        o=json.loads(ln)
        if isinstance(o,dict) and 'data' in o and 'id' in o: items.append(o)
BR={"SAMSUNG":"Samsung","CANON":"Canon","LUMIX":"Panasonic","PANASONIC":"Panasonic","SONY":"Sony","OLYMPUS":"Olympus","NIKON":"Nikon","FUJIFILM":"Fujifilm","KODAK":"Kodak","INSTAX MINI":"Fujifilm","INSTAX":"Fujifilm"}
FIX={"034ec8e6xs3j54uk958z":{"modelo":"Instax Mini 12","tipo":"Cámara instantánea"}}
SMALL={"de","del","la","el","los","las","y","para","con","en","a","por","sin"}
def marca(d):
    m=(d.get("marca") or d["modelo"].split()[0]).strip()
    return BR.get(m.upper(),m[:1].upper()+m[1:].lower() if m.isupper() else m)
def modelo(d,mk):
    m=d["modelo"].strip()
    for p in [d.get("marca",""),mk,"PANASONIC","Panasonic"]:
        if p and m.upper().startswith(p.upper()+" "): m=m[len(p)+1:]
    return " ".join(w.capitalize() if (w.isalpha() and w.isupper() and len(w)>3) else w for w in m.split())
def fixcase(m):
    o=[]
    for i,w in enumerate(m.split()):
        lw=w.lower()
        if i==0: o.append(w[:1]+w[1:].lower() if w.isalpha() else w)
        elif lw in SMALL or (w.isalpha() and len(w)>3): o.append(lw)
        else: o.append(w)
    return " ".join(o)
def acc_name(d):
    m=d["modelo"].strip(); mk=(d.get("marca") or "").strip()
    if mk and m.upper().startswith(mk.upper()+" "): m=m[len(mk)+1:]
    return fixcase(m) if m.isupper() else m
def caract(t):
    t=re.sub(r'[\U0001F300-\U0001FAFF]','',t or "")
    o=[]
    for x in re.split(r'\n+|,\s*(?=[A-ZÁÉÍÓÚÑ0-9])|\.\s+(?=[A-ZÁÉÍÓÚÑ])',t):
        x=re.sub(r'\s+,',',',re.sub(r'^[\s*•-]+','',x).strip().rstrip('.').strip())
        if x and x.isupper() and len(x)>3: x=fixcase(x)
        if x: o.append(x[:1].upper()+x[1:])
    return o
def incl(t):
    o=[]
    for x in (t or "").split(","):
        x=x.strip()
        if x:
            if x.isupper(): x=x.lower()
            o.append(x[:1].upper()+x[1:])
    return o
def lcd(tipo,cs):
    t=" ".join(cs); r=[]
    if "video" in (tipo or "").lower() and re.search(r'full hd',t,re.I): r.append("FULL HD")
    m=re.search(r'(\d+(?:[.,]\d+)?)\s*(?:megap|MP\b)',t,re.I)
    if m: r.append(m.group(1).replace(",",".")+" MP")
    z=re.search(r'(\d+(?:[.,]\d+)?)\s*x\b',t,re.I)
    if z: r.append(z.group(1).replace(",",".")+"X")
    if re.search(r'wi-?fi',t,re.I): r.append("WI-FI")
    return r[:2]
html=open(os.path.join(ROOT,'index.html'),encoding='utf8').read()
PAT=r'(<script type="application/json" id="catalogo-data">)(.*?)(</script>)'
m=re.search(PAT,html,re.S); old=json.loads(m.group(2))
prev={c["id"]:c for c in old["camaras"]}
cams=[]; need=[]
for it in sorted(items,key=lambda x:x["updatedAt"],reverse=True):
    d=it["data"]
    if not d.get("catalogo") or d.get("estado")!="disponible" or d.get("ejemplo"): continue
    acc=d.get("tipo")=="Accesorio"; fx=FIX.get(it["id"],{})
    mk=(marca(d) if d.get("marca") else "") if acc else marca(d); cs=caract(d.get("caract",""))
    e={"id":it["id"],"marca":mk,"modelo":fx.get("modelo",acc_name(d) if acc else modelo(d,mk)),"tipo":fx.get("tipo",d.get("tipo") or "Digicam"),"precio":d["precio"]}
    if isinstance(d.get("precioAntes"),(int,float)) and d["precioAntes"]>d["precio"]: e["antes"]=d["precioAntes"]
    e["lcd"]=lcd(e["tipo"],cs); e["caract"]=cs; e["incluye"]=incl(d.get("incluye",""))
    if not acc: e["test"]={"uso":d.get("uso") or [],"estilo":d.get("estilo") or "","nota":d.get("nota") or (cs[0] if cs else "")}
    ids=[f["id"] for f in d.get("fotos",[])]
    p=prev.get(it["id"])
    if p and len(p.get("fotos",[]))==len(ids) and all(os.path.exists(os.path.join(ROOT,f)) for f in p["fotos"]):
        e["fotos"]=p["fotos"]
    else:
        e["fotos"]=["fotos/%s.jpg"%i for i in ids]
        need+=[i for i in ids if not os.path.exists(os.path.join(ROOT,"fotos/%s.jpg"%i))]
    if str(d.get("igPost","")).startswith("https://"): e["ig"]=d["igPost"]
    cams.append(e)
if not cams: sys.exit("0 productos marcados para la web: no cambié nada.")
same=json.dumps(old["camaras"],sort_keys=True)==json.dumps(cams,sort_keys=True)
out={"config":dict(old["config"],actualizado=old["config"]["actualizado"] if same else sys.argv[2]),"camaras":cams}
s=json.dumps(out,ensure_ascii=False,separators=(",",":")).replace("<",chr(92)+"u003c")
open(os.path.join(ROOT,'index.html'),'w',encoding='utf8').write(html[:m.start(2)]+s+html[m.end(2):])
was={c["id"]:c["modelo"] for c in old["camaras"]}; now={c["id"]:c["modelo"] for c in cams}
print("SIN CAMBIOS" if same else "CAMBIOS")
print(len(cams),"productos. Entraron:",[now[i] for i in now if i not in was] or "ninguno","Salieron:",[was[i] for i in was if i not in now] or "ninguno")
for c in cams:
    a=prev.get(c["id"])
    if a and (a["precio"],a.get("antes"))!=(c["precio"],c.get("antes")): print("Precio:",c["modelo"],a["precio"],"->",c["precio"])
print("En descuento:",", ".join(c["modelo"] for c in cams if "antes" in c) or "ninguno")
if need: print("DESCARGAR (read_asset del inventario 25d0161b-040e-45bc-9e8c-5bef573d1136, guardar como fotos/<id>.jpg):"," ".join(need))
