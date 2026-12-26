#!/usr/bin/env python3
"""Atlas Abierto: descarga imágenes libres de Wikimedia Commons para las fichas.
Uso:  python3 tools/imagenes/bajar_imagenes.py tools/imagenes/listas/<mapa>.json
Guarda las imágenes reducidas (~100 KB) en img/<mapa>/ y la atribución (autor, fecha, licencia)
en tools/imagenes/resultados/<mapa>.json. Solo acepta dominio público, CC0 y CC BY / CC BY-SA.
Para entradas con "search" baja la primera candidata con licencia libre. Salta las ya descargadas."""
import sys, re, json, time, os, io, html, requests
from PIL import Image
API="https://commons.wikimedia.org/w/api.php"
UA={"User-Agent":"AtlasAbierto/1.0 (https://atlasabierto.org; atlas educativo abierto) python-requests"}
OK=re.compile(r"^(public domain|pd[-\s]|cc0|cc[-\s]by(-sa)?[-\s\d.]*$|cc[-\s]by(-sa)?[-\s]\d)",re.I)
NO=re.compile(r"(nc|nd|gfdl$|fair use|non-?commercial)",re.I)
def api(**p):
    p.update(format="json"); time.sleep(2)
    for i in range(4):
        r=requests.get(API,params=p,headers=UA,timeout=40)
        if r.status_code==200:
            try:
                j=r.json()
                if "error" not in j and ("query" in j): return j
            except ValueError: pass
        time.sleep(10*(i+1))
    raise RuntimeError('Commons no responde con datos')
def clean(s): return html.unescape(re.sub(r"<[^>]+>","",s or "")).strip()
def info(title):
    d=api(action="query",titles="File:"+title,prop="imageinfo",iiprop="url|extmetadata|size",iiurlwidth=1100)
    pg=list(d["query"]["pages"].values())[0]
    if "imageinfo" not in pg: return None
    ii=pg["imageinfo"][0]; m=ii["extmetadata"]
    lic=clean(m.get("LicenseShortName",{}).get("value"))
    return dict(file=pg["title"][5:],lic=lic,desc=clean(m.get("ImageDescription",{}).get("value")),url=ii.get("thumburl") or ii["url"],
        author=clean(m.get("Artist",{}).get("value")) or "Autor desconocido",
        date=clean(m.get("DateTimeOriginal",{}).get("value")) or clean(m.get("DateTime",{}).get("value")),
        page=ii["descriptionurl"])
STOP={"painting","photograph","engraving","miniature","portrait","document","illustration","lithograph","relief","picture","drawing"}
def relevante(q,i):
    if not i: return False
    ws=[w for w in re.findall(r"\w+",q.lower()) if len(w)>4 and w not in STOP]
    txt=(i["file"]+" "+i["desc"]).lower()
    return (not ws) or any(w in txt for w in ws)
def libre(i): return bool(i) and bool(OK.search(i["lic"])) and not NO.search(i["lic"])
def buscar(q):
    d=api(action="query",list="search",srsearch=q,srnamespace=6,srlimit=10)
    t=[x["title"][5:] for x in d["query"]["search"]]
    return [x for x in t if x.lower().endswith((".jpg",".jpeg",".png"))][:4]
def bajar(i,dest):
    time.sleep(2); r=requests.get(i["url"],headers=UA,timeout=90); r.raise_for_status()
    im=Image.open(io.BytesIO(r.content)).convert("RGB"); im.thumbnail((900,900))
    q=82
    while True:
        b=io.BytesIO(); im.save(b,"JPEG",quality=q,optimize=True)
        if b.tell()<130000 or q<50: break
        q-=8
    open(dest,"wb").write(b.getvalue())
def slug(t): return re.sub(r"[^a-z0-9]+","-",__import__("unicodedata").normalize("NFKD",t.lower()).encode("ascii","ignore").decode()).strip("-")[:40]
lista=json.load(open(sys.argv[1],encoding="utf-8")); mapa=lista["mapa"]
imgdir=os.path.join("img",mapa); os.makedirs(imgdir,exist_ok=True); os.makedirs("tools/imagenes/resultados",exist_ok=True)
resf=f"tools/imagenes/resultados/{mapa}.json"
res=json.load(open(resf,encoding="utf-8")) if os.path.exists(resf) else []
hechas={r["estrella"] for r in res}; log=[]
def guardar(): json.dump(res,open(resf,"w",encoding="utf-8"),ensure_ascii=False,indent=1)
for e in lista["imagenes"]:
  try:
    if e["estrella"] in hechas: continue
    cand=[e["file"]] if "file" in e else buscar(e["search"])
    elegido=None
    for c in cand:
        i=info(c)
        log.append(f'{e["estrella"]} | {c} | {i["lic"] if i else "NO ENCONTRADO"}')
        if libre(i) and ('file' in e or relevante(e['search'],i)): elegido=i; break
    if not elegido: print("SIN IMAGEN LIBRE:",e["estrella"]); continue
    dest=slug(e["estrella"])+".jpg"; bajar(elegido,os.path.join(imgdir,dest))
    cap=e.get("cap") or (elegido["desc"][:140].rstrip(" .,;")+". "+elegido["author"][:60]+".")
    res.append(dict(estrella=e["estrella"],src=f"img/{mapa}/{dest}",alt=e.get("alt") or e["estrella"],cap=cap,
        autor=elegido["author"],fecha=elegido["date"],lic=elegido["lic"],url=elegido["page"],archivo=elegido["file"]))
    print("OK",e["estrella"],"→",elegido["file"],"|",elegido["lic"]); guardar()
  except Exception as ex:
    print("ERROR en",e["estrella"],":",repr(ex)[:150]); log.append(f'{e["estrella"]} | ERROR {ex!r}'[:200])
json.dump(res,open(resf,"w",encoding="utf-8"),ensure_ascii=False,indent=1)
open(f"tools/imagenes/resultados/{mapa}.registro.txt","a",encoding="utf-8").write("\n".join(log)+"\n")
