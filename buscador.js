/* Atlas Abierto — buscador dentro del mapa: escribe un nombre, el mapa se acerca y lo señala.
   Todo en el navegador, sin enviar nada a ningún sitio. */
(function(){
  'use strict';
  var frame=document.querySelector('.map-frame-screen')||document.querySelector('.map-frame');
  var svg=frame&&frame.querySelector('svg');
  if(!svg)return;
  var NS='http://www.w3.org/2000/svg';
  var TIPO={river:'Río',lake:'Lago',country:'País',capital:'Capital',sea:'Mar',mountain:'Cordillera',peak:'Pico',plain:'Llanura',
    region:'Región',feature:'Accidente',cape:'Cabo',gulf:'Golfo',strait:'Estrecho',island:'Isla',peninsula:'Península',
    prov:'Provincia',ccaa:'Comunidad autónoma',capprov:'Capital de provincia',capccaa:'Capital de comunidad',
    volcano:'Volcán',hill:'Colina',plate:'Placa',tect:'Tectónica',quake:'Terremoto'};
  function norm(s){return (s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9ñ ]+/g,' ').replace(/\s+/g,' ').trim();}
  function visible(el){return el.getClientRects().length>0;}

  /* índice: una entrada por nombre + tipo */
  var idx=null;
  function build(){
    var map={};
    [].forEach.call(svg.querySelectorAll('[data-name]'),function(el){
      var n=el.getAttribute('data-name');
      if(!n||/^[A-Z]{2,3}$/.test(n))return;
      var cl=(el.getAttribute('class')||'');
      if(/neighbor|bg-|^legend/.test(cl))return;
      var tp=el.getAttribute('data-cat')||el.getAttribute('data-level')||'';
      var isDot=/capital-(dot|label)/.test(cl);
      if(isDot)tp=tp==='prov'?'capprov':tp==='ccaa'?'capccaa':'capital';
      var k=n+'|'+tp;
      (map[k]=map[k]||{name:n,tipo:tp,els:[]}).els.push(el);
    });
    idx=Object.keys(map).map(function(k){var e=map[k];e.n=norm(e.name);return e;});
  }

  /* caja de un conjunto de elementos en coordenadas del mapa (viewBox) */
  function caja(els){
    var shapes=els.filter(function(e){return e.tagName!=='text'&&visible(e);});
    var use=shapes.length?shapes:els.filter(visible);
    if(!use.length)return null;
    var inv=svg.getScreenCTM().inverse(),x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
    use.forEach(function(el){
      var b=el.getBBox(),m=inv.multiply(el.getScreenCTM());
      [[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].forEach(function(p){
        var q=svg.createSVGPoint();q.x=p[0];q.y=p[1];q=q.matrixTransform(m);
        x0=Math.min(x0,q.x);y0=Math.min(y0,q.y);x1=Math.max(x1,q.x);y1=Math.max(y1,q.y);
      });
    });
    return {x:x0,y:y0,w:x1-x0,h:y1-y0};
  }

  var ring=[],timer=null;
  function quitar(){ring.forEach(function(g){if(g.parentNode)g.parentNode.removeChild(g);});ring=[];clearTimeout(timer);}
  function señalar(els,r){
    quitar();
    var vb=svg.viewBox.baseVal,u=vb.width/100;
    var shapes=els.filter(function(e){return e.tagName!=='text'&&visible(e);});
    function marca(g,fill){
      g.setAttribute('class','busq-ring');g.setAttribute('pointer-events','none');
      ['data-name','data-cat','data-level','id','style','filter','opacity'].forEach(function(a){g.removeAttribute(a);});
      g.setAttribute('fill',fill);g.setAttribute('stroke','#d9381e');
      g.setAttribute('stroke-width',(u*0.3).toFixed(2));g.setAttribute('stroke-linejoin','round');
    }
    if(shapes.length){
      shapes.forEach(function(el){
        var g=el.cloneNode(false);
        if(g.tagName==='circle'){g.setAttribute('r',(parseFloat(g.getAttribute('r'))||u*0.3)*2.4);marca(g,'rgba(217,56,30,.18)');}
        else{var d=g.getAttribute('d')||'',cerrado=/z/i.test(d)||g.tagName!=='path';marca(g,cerrado?'rgba(217,56,30,.28)':'none');if(!cerrado)g.setAttribute('stroke-width',(u*0.42).toFixed(2));}
        el.parentNode.insertBefore(g,el.nextSibling);ring.push(g);
      });
    }else{
      var pad=u*0.4,g=document.createElementNS(NS,'rect');
      g.setAttribute('x',r.x-pad);g.setAttribute('y',r.y-pad);g.setAttribute('width',r.w+2*pad);g.setAttribute('height',r.h+2*pad);
      g.setAttribute('rx',pad);marca(g,'rgba(217,56,30,.15)');svg.appendChild(g);ring.push(g);
    }
    if(r.w<u*3&&r.h<u*3){
      var c=document.createElementNS(NS,'circle');c.setAttribute('cx',r.x+r.w/2);c.setAttribute('cy',r.y+r.h/2);c.setAttribute('r',(u*1.5).toFixed(2));
      marca(c,'none');svg.appendChild(c);ring.push(c);
    }
    var n=0;
    (function parpadeo(){if(!ring.length)return;n++;ring.forEach(function(g){g.style.opacity=(n%2)?'1':'.3';});if(n<9)timer=setTimeout(parpadeo,380);else timer=setTimeout(quitar,2500);})();
  }

  function ir(e){
    var r=caja(e.els);
    if(!r){aviso('«'+e.name+'» está oculto con tu personalización actual: actívalo en «Personaliza este mapa».');return;}
    aviso('');
    var inset=e.els.some(function(x){return x.closest&&x.closest('[id*="canarias"],[id*="inset"],[id*="recuadro"]');});
    if(window.AtlasZoom){if(inset)window.AtlasZoom.reset();else window.AtlasZoom.fit(r.x+r.w/2,r.y+r.h/2,r.w,r.h);}
    señalar(e.els,r);
  }

  /* interfaz */
  var css=document.createElement('style');css.textContent=
   '.busq{position:relative;flex:1 1 220px;max-width:340px;min-width:150px}'+
   '.busq input{width:100%;box-sizing:border-box;height:34px;border:1px solid var(--line-strong,#8a8f7d);border-radius:6px;padding:0 10px 0 32px;font:14px "IBM Plex Sans",sans-serif;background:var(--paper,#f4efe0) url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%234B5A45\' stroke-width=\'2.2\' stroke-linecap=\'round\'><circle cx=\'10.5\' cy=\'10.5\' r=\'6.5\'/><path d=\'M15.5 15.5L21 21\'/></svg>") no-repeat 9px center/16px;color:var(--ink,#22301F)}'+
   '.busq input:focus{outline:2px solid var(--gold,#B8862B);outline-offset:-1px}'+
   '.busq ul{position:absolute;left:0;right:0;top:38px;z-index:70;margin:0;padding:4px 0;list-style:none;background:var(--paper,#f4efe0);border:1px solid var(--line-strong,#8a8f7d);border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.2);max-height:300px;overflow-y:auto}'+
   '.busq li{padding:7px 12px;font-size:14px;cursor:pointer;display:flex;justify-content:space-between;gap:10px;color:var(--ink,#22301F)}'+
   '.busq li small{font:11px "IBM Plex Mono",monospace;color:var(--ink-soft,#4B5A45);white-space:nowrap}'+
   '.busq li.sel,.busq li:hover{background:var(--ink,#22301F);color:var(--paper,#f4efe0)}'+
   '.busq li.sel small,.busq li:hover small{color:inherit;opacity:.8}'+
   '.busq-msg{margin:0;padding:6px 10px;font-size:12.5px;background:#fff6d8;color:#5a4a1f;border-bottom:1px solid var(--line-strong,#8a8f7d)}'+
   'body.mudo .busq,body.juego-on .busq{display:none}'+
   '@media (max-width:760px){.busq{max-width:none;flex:1 1 auto}.busq input{height:40px;font-size:16px}}'+
   '@media print{.busq,.busq-msg,.busq-ring{display:none !important}}';
  document.head.appendChild(css);

  var bar=frame.querySelector('.zoom-bar');
  if(!bar)return;
  var box=document.createElement('div');box.className='busq';
  box.innerHTML='<input type="search" placeholder="Buscar en el mapa…" aria-label="Buscar un nombre en el mapa" autocomplete="off" spellcheck="false"><ul role="listbox" hidden></ul>';
  bar.insertBefore(box,bar.firstChild);
  var inp=box.querySelector('input'),ul=box.querySelector('ul');
  var msg=document.createElement('p');msg.className='busq-msg';msg.hidden=true;bar.parentNode.insertBefore(msg,bar.nextSibling);
  function aviso(t){msg.textContent=t;msg.hidden=!t;}

  var lista=[],sel=-1;
  function pintar(){
    ul.innerHTML='';
    lista.forEach(function(e,i){
      var li=document.createElement('li');li.setAttribute('role','option');
      li.innerHTML='<span></span><small></small>';
      li.firstChild.textContent=e.name;li.lastChild.textContent=TIPO[e.tipo]||'';
      if(i===sel)li.className='sel';
      li.addEventListener('mousedown',function(ev){ev.preventDefault();elegir(i);});
      ul.appendChild(li);
    });
    ul.hidden=!lista.length;
  }
  function buscar(){
    if(!idx)build();
    var q=norm(inp.value);
    if(!q){lista=[];sel=-1;pintar();return;}
    var a=[],b=[],c=[];
    /* palabras sueltas: «río tajo» encuentra «Tajo» (el tipo cuenta como palabra) y se ignoran «de», «del», «la»… */
    var toks=q.split(' ').filter(function(t){return !/^(de|del|la|las|el|los|y|en)$/.test(t);});
    if(!toks.length)toks=q.split(' ');
    idx.forEach(function(e){
      var p=e.n.indexOf(q);
      if(p===0||e.n.indexOf(' '+q)>-1){a.push(e);return;}
      if(p>-1){b.push(e);return;}
      var tp=norm(TIPO[e.tipo]||''),hay=' '+e.n+' '+tp;
      var ok=toks.every(function(t){
        if(hay.indexOf(' '+t)>-1)return true;
        return t.length>3&&/s$/.test(t)&&(' '+tp).indexOf(' '+t.slice(0,-1))>-1;
      });
      if(ok)c.push(e);
    });
    a.sort(function(x,y){return x.n.length-y.n.length;});
    c.sort(function(x,y){return x.n.length-y.n.length;});
    lista=a.concat(c,b).filter(function(e){return e.els.some(visible);}).slice(0,8);sel=lista.length?0:-1;pintar();
    if(!lista.length){ul.innerHTML='<li style="cursor:default">Sin resultados</li>';ul.hidden=false;}
  }
  function elegir(i){
    var e=lista[i];if(!e)return;
    inp.value=e.name;lista=[];ul.hidden=true;inp.blur();
    if(window.matchMedia('(max-width:760px)').matches)try{frame.scrollIntoView({block:'start',behavior:'smooth'});}catch(x){}
    ir(e);
  }
  /* llegada desde la home: ?b=Nombre&t=tipo → acerca el mapa y señala ese elemento */
  (function(){
    var m=/[?&]b=([^&]+)/.exec(location.search);if(!m)return;
    var nom,tp='';try{nom=decodeURIComponent(m[1].replace(/\+/g,' '));var t2=/[?&]t=([^&]+)/.exec(location.search);if(t2)tp=decodeURIComponent(t2[1]);}catch(x){return;}
    var intentos=0;
    (function probar(){
      intentos++;
      if(!window.AtlasZoom&&intentos<20){setTimeout(probar,150);return;}
      if(!idx)build();
      var q=norm(nom),e=null;
      idx.forEach(function(x){if(!e&&x.n===q&&(!tp||x.tipo===tp))e=x;});
      if(!e)idx.forEach(function(x){if(!e&&x.n===q)e=x;});
      if(!e)return;
      inp.value=e.name;
      try{frame.scrollIntoView({block:'start',behavior:'smooth'});}catch(x){}
      ir(e);
    })();
  })();
  inp.addEventListener('input',function(){aviso('');buscar();});
  inp.addEventListener('focus',function(){if(inp.value)buscar();});
  inp.addEventListener('blur',function(){setTimeout(function(){ul.hidden=true;},120);});
  inp.addEventListener('keydown',function(ev){
    if(ev.key==='ArrowDown'&&lista.length){ev.preventDefault();sel=(sel+1)%lista.length;pintar();}
    else if(ev.key==='ArrowUp'&&lista.length){ev.preventDefault();sel=(sel-1+lista.length)%lista.length;pintar();}
    else if(ev.key==='Enter'){ev.preventDefault();if(sel>-1)elegir(sel);}
    else if(ev.key==='Escape'){inp.value='';lista=[];ul.hidden=true;quitar();aviso('');if(window.AtlasZoom)window.AtlasZoom.reset();}
  });
  window.addEventListener('beforeprint',quitar);
})();
