#!/usr/bin/env python3
"""Conecta las imágenes descargadas a las fichas (lugares/<mapa>.js). Uso: python3 tools/imagenes/aplicar.py [mapa ...] [--sin "Estrella 1" ...]
Salta estrellas que ya tienen imagen o que se listan tras --sin."""
import json,sys,os,re
a=sys.argv[1:]; sin=set(a[a.index("--sin")+1:]) if "--sin" in a else set(); mapas=[x for x in (a[:a.index("--sin")] if "--sin" in a else a)]
import glob
for p in sorted(glob.glob("tools/imagenes/resultados/*.json")):
    mapa=os.path.basename(p)[:-5]
    if mapas and mapa not in mapas: continue
    f=("mexico/lugares/" if os.path.exists(f"mexico/lugares/{mapa}.js") else "lugares/")+mapa+".js"
    s=open(f,encoding="utf-8").read(); n=0
    for r in json.load(open(p,encoding="utf-8")):
        if r["estrella"] in sin: continue
        key='"%s": {\n"k": '%r["estrella"]
        if s.count(key)!=1: continue
        img=dict(src=r["src"],alt=r["alt"],cap=r["cap"],url=r["url"],lic=r["lic"]+" · Wikimedia Commons")
        s=s.replace(key,'"%s": {\n"img": %s,\n"k": '%(r["estrella"],json.dumps(img,ensure_ascii=False))); n+=1
    open(f,"w",encoding="utf-8").write(s); print(mapa,n)
