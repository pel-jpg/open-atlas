#!/usr/bin/env python3
"""Genera tools/imagenes/revision.html: hoja de contactos para revisar las imágenes elegidas."""
import json,glob,html
f=[]
for p in sorted(glob.glob("tools/imagenes/resultados/*.json")):
    for r in json.load(open(p,encoding="utf-8")):
        f.append(f'<figure><img src="../../{r["src"]}" loading="lazy"><figcaption><b>{html.escape(p.split("/")[-1][:-5])}</b> · {html.escape(r["estrella"])}<br>{html.escape(r["archivo"])} · <a href="{r["url"]}">{html.escape(r["lic"])}</a><br>{html.escape(r["cap"])}</figcaption></figure>')
open("tools/imagenes/revision.html","w",encoding="utf-8").write('<meta charset="utf-8"><title>Revisión de imágenes</title><style>body{font:14px sans-serif;margin:16px}figure{display:inline-block;width:300px;margin:8px;vertical-align:top}img{width:100%;height:200px;object-fit:contain;background:#eee}figcaption{font-size:12px}</style><h1>Revisión de imágenes ('+str(len(f))+')</h1>'+"".join(f))
