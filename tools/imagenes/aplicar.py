#!/usr/bin/env python3
"""Conecta las imágenes descargadas a las fichas (lugares/<mapa>.js). Uso: python3 tools/imagenes/aplicar.py [mapa ...] [--sin "Estrella 1" ...]
Si la estrella ya tiene imagen de este proceso, la actualiza. Salta las que se listan tras --sin."""
import json,sys,os,re,glob
a=sys.argv[1:]; sin=set(a[a.index("--sin")+1:]) if "--sin" in a else set(); mapas=a[:a.index("--sin")] if "--sin" in a else a
def autor(x):
    x=re.sub(r"\s+"," ",x or "").strip()
    if re.search(r"unknown|anonymous|desconocid|^original uploader|uploader|^subido por|^http|^desconhecido",x,re.I) and len(x)<60 and not re.search(r"[A-Z][a-z]+ [A-Z][a-z]+",re.sub(r"unknown (author|artist)|anonymous","",x,flags=re.I)): return "Autor desconocido"
    x=re.sub(r"\s*Details on Google Art Project.*","",x); x=re.sub(r"^(Photograph|Photo) by ","",x)
    return x[:70].rstrip(" .,;")
def cap(r):
    nom=re.sub(r"\s*\([^)]*\)","",r["estrella"]).strip()
    return f"{nom}. {autor(r['autor'])}."
for p in sorted(glob.glob("tools/imagenes/resultados/*.json")):
    mapa=os.path.basename(p)[:-5]
    if mapas and mapa not in mapas: continue
    f=("mexico/lugares/" if os.path.exists(f"mexico/lugares/{mapa}.js") else "lugares/")+mapa+".js"
    s=open(f,encoding="utf-8").read(); n=0
    for r in json.load(open(p,encoding="utf-8")):
        if r["estrella"] in sin: continue
        img=json.dumps(dict(src=r["src"],alt=r["alt"],cap=cap(r),url=r["url"],lic=r["lic"]+" · Wikimedia Commons"),ensure_ascii=False)
        k='"%s": {\n'%r["estrella"]
        if s.count(k)!=1: continue
        i=s.index(k)+len(k)
        if s.startswith('"img": ',i):
            j=s.index("\n",i); s=s[:i]+'"img": '+img+","+s[j:]
        else: s=s[:i]+'"img": '+img+",\n"+s[i:]
        n+=1
    open(f,"w",encoding="utf-8").write(s); print(mapa,n)
