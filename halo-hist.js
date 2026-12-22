/* Atlas Abierto · etiquetas de los mapas históricos: texto oscuro sin borde sobre fondos claros;
   borde claro solo cuando la etiqueta cae sobre un fondo oscuro. Se recalcula tras cada cambio de etapa. */
(function(){
  var svg=document.getElementById('mapsvg');
  var GEO='text.label,text.capital-label,text.peak-label2,text.range-label2,text.region-label,text.region-label2,text.feature-label,text.feature-label2,text.lake-label,text.lake-label2,text.river-label,text.river-label2,text.island-label';
  if(!svg){ var all=[].slice.call(document.querySelectorAll('svg')).filter(function(v){ return v.querySelector('text.label,text.capital-label,text.feature-label2,text.river-label,text.region-label'); });
    all.sort(function(a,b){ var x=a.getBoundingClientRect(),y=b.getBoundingClientRect(); return y.width*y.height-x.width*x.height; }); svg=all[0]; if(svg) svg.setAttribute('data-geo','1'); }
  if(!svg) return;
  var st=document.createElement('style');
  var HS=['clabel','evlabel','reg','muro-t','river-t'], GS=GEO.split(',').map(function(x){ return x.replace('text',''); });
  var sel=function(pre,suf){ return HS.map(function(c){ return pre+'.'+c+suf; }).concat(GS.map(function(c){ return '[data-geo] text'+c+suf; })).join(','); };
  st.textContent=sel('#mapsvg ','')+'{stroke:none!important}'+
    sel('#mapsvg ','.hl')+'{stroke:rgba(236,228,210,.92)!important;stroke-width:2.2px}'+
    '#mapsvg.hit *{pointer-events:auto!important}';
  document.head.appendChild(st);
  var SEL='.clabel,.evlabel,.reg,.muro-t,.river-t,'+GEO;
  function vis(e){ while(e&&e!==svg){ var cs=getComputedStyle(e); if(cs.display==='none'||cs.visibility==='hidden') return false; e=e.parentNode; } return true; }
  function lum(c){ var m=c.match(/[\d.]+/g); if(!m||m.length<3) return null; if(m.length>3&&+m[3]===0) return null;
    function f(v){ v/=255; return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4); }
    return .2126*f(+m[0])+.7152*f(+m[1])+.0722*f(+m[2]); }
  var shapes=[];
  function ref(u){ var h=(u.getAttribute('href')||u.getAttributeNS('http://www.w3.org/1999/xlink','href')||'').replace('#',''); return h&&document.getElementById(h); }
  function clipOf(n){ var c=n.getAttribute&&n.getAttribute('clip-path'); if(!c) return null; var m=c.match(/#([^)'"]+)/); var ce=m&&document.getElementById(m[1]); return ce?[].slice.call(ce.children):null; }
  function inside(n,p,clips,fr,depth){
    if(depth>8||!n||!n.tagName) return false;
    var tg=n.tagName.toLowerCase(), c=clipOf(n);
    if(c) clips=clips.concat([c]);
    if(tg==='g'||tg==='svg'){ for(var i=0;i<n.children.length;i++) if(inside(n.children[i],p,clips,fr,depth+1)) return true; return false; }
    if(tg==='use'){ return inside(ref(n),p,clips,fr,depth+1); }
    if(!n.isPointInFill||tg==='clippath'||tg==='pattern'||tg==='defs') return false;
    try{
      var old=n.style.fillRule; n.style.fillRule=fr; var ok=n.isPointInFill(p); n.style.fillRule=old;
      if(!ok) return false;
      for(var k=0;k<clips.length;k++){ var any=false; for(var j=0;j<clips[k].length;j++){ try{ if(clips[k][j].isPointInFill(p)){ any=true; break; } }catch(e){} } if(!any) return false; }
      return true;
    }catch(e){ return false; }
  }
  function collect(){
    shapes=[];
    [].slice.call(svg.querySelectorAll('path,polygon,rect,circle,ellipse,image,use')).forEach(function(e){
      if(e.closest('text,defs,clipPath,mask,pattern,symbol')) return;
      var c=e.classList; if(c&&(c.contains('star')||c.contains('cdot')||c.contains('hit-area'))) return;
      if(!vis(e)) return;
      var rr=e.getBoundingClientRect(); if(rr.width<3||rr.height<3) return;
      if(e.tagName.toLowerCase()==='image'){ shapes.push({e:e,img:1,r:rr}); return; }
      var cs=getComputedStyle(e); if(!cs.fill||cs.fill==='none'||cs.display==='none'||cs.visibility==='hidden') return;
      var op=parseFloat(cs.fillOpacity)*parseFloat(cs.opacity); if(!(op>=.35)) return;
      var l=/^url\(/.test(cs.fill)?(e.setAttribute('data-hat','1'),1):lum(cs.fill); if(l===null) return; var rgb=cs.fill.match(/[\d.]+/g); if(rgb&&+rgb[2]>+rgb[0]+25&&l<.16) l=0;
      shapes.push({e:e,l:l,r:rr,fr:cs.fillRule,cl:clipOf(e)});
    });
  }
  function pix(im,p){
    try{
      if(!im.__c){ var src=im.getAttribute('href')||im.getAttributeNS('http://www.w3.org/1999/xlink','href'); var I=new Image(); I.src=src;
        if(!I.complete||!I.naturalWidth) return null;
        var c=document.createElement('canvas'); c.width=I.naturalWidth; c.height=I.naturalHeight; var g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(I,0,0); im.__c=c; im.__g=g; }
      var bx=+im.getAttribute('x')||0, by=+im.getAttribute('y')||0, bw=+im.getAttribute('width'), bh=+im.getAttribute('height');
      var u=(p.x-bx)/bw, w=(p.y-by)/bh; if(u<0||u>1||w<0||w>1) return null;
      var d=im.__g.getImageData(Math.min(im.__c.width-1,Math.floor(u*im.__c.width)),Math.min(im.__c.height-1,Math.floor(w*im.__c.height)),1,1).data;
      if(d[3]<200) return null; return lum('rgb('+d[0]+','+d[1]+','+d[2]+')');
    }catch(e){ return null; }
  }
  function under(x,y){
    for(var i=shapes.length-1;i>=0;i--){ var s=shapes[i], r=s.r;
      if(x<r.left||x>r.right||y<r.top||y>r.bottom) continue;
      var m=s.e.getScreenCTM(); if(!m) continue;
      var p=new DOMPoint(x,y).matrixTransform(m.inverse());
      if(s.img){ var v=pix(s.e,p); if(v===null) continue; return v; }
      if(inside(s.e,p,s.cl?[s.cl]:[],s.fr,0)) return s.l;
    }
    return null;
  }
  function knock(ts){
    var NS='http://www.w3.org/2000/svg', defs=svg.querySelector('defs')||svg.insertBefore(document.createElementNS(NS,'defs'),svg.firstChild);
    var m=document.getElementById('lblmask'); if(m) m.remove();
    m=document.createElementNS(NS,'mask'); m.setAttribute('id','lblmask'); m.setAttribute('maskUnits','userSpaceOnUse');
    var vb=svg.viewBox.baseVal; m.setAttribute('x',vb.x-200); m.setAttribute('y',vb.y-200); m.setAttribute('width',vb.width+400); m.setAttribute('height',vb.height+400);
    var bg=document.createElementNS(NS,'rect'); bg.setAttribute('x',vb.x-200); bg.setAttribute('y',vb.y-200); bg.setAttribute('width',vb.width+400); bg.setAttribute('height',vb.height+400); bg.setAttribute('fill','#fff'); m.appendChild(bg);
    var inv=svg.getScreenCTM().inverse();
    ts.forEach(function(t){ var r=t.getBoundingClientRect(); if(!r.width) return;
      var a=new DOMPoint(r.left,r.top).matrixTransform(inv), b=new DOMPoint(r.right,r.bottom).matrixTransform(inv), pad=(b.y-a.y)*.18;
      var k=document.createElementNS(NS,'rect'); k.setAttribute('x',a.x-pad); k.setAttribute('y',a.y-pad*.4); k.setAttribute('width',b.x-a.x+2*pad); k.setAttribute('height',b.y-a.y+pad*.8); k.setAttribute('rx',pad); k.setAttribute('fill','#000'); m.appendChild(k); });
    defs.appendChild(m);
    [].slice.call(svg.querySelectorAll('[data-hat]')).forEach(function(e){ e.setAttribute('mask','url(#lblmask)'); });
  }
  function minfont(ts){
    if(svg.hasAttribute('data-geo')) return 0;
    var sc=svg.getScreenCTM(); if(!sc) return; var k=Math.hypot(sc.a,sc.b)||1, MIN=window.innerWidth<600?7.5:10, ch=0;
    ts.forEach(function(t){
      if(t.__fs===undefined){ t.__fs=t.style.fontSize||''; t.__fp=parseFloat(getComputedStyle(t).fontSize)||0; }
      var px=t.__fp*k;
      if(px<MIN){ t.style.fontSize=(MIN/k).toFixed(2)+'px'; ch=1; } else if(t.style.fontSize!==t.__fs){ t.style.fontSize=t.__fs; }
    });
    return ch;
  }
  function run(){
    collect();
    var ts=[].slice.call(svg.querySelectorAll(SEL)).filter(function(t){ return t.textContent.trim()&&vis(t); });
    try{ if(minfont(ts)&&window.__declutter) window.__declutter(); }catch(e){}
    [].slice.call(svg.querySelectorAll('[data-hat]')).forEach(function(e){ e.style.opacity='.5'; });
    ts.forEach(function(t){
      var r=t.getBoundingClientRect(); if(!r.width) return;
      var y=r.top+r.height*.55, xs=[r.left+r.width*.2,r.left+r.width*.5,r.left+r.width*.8], s=0,n=0;
      xs.forEach(function(x){ var l=under(x,y); if(l!==null){ s+=l; n++; } });
      var dark=n&&s/n<.075&&!t.hasAttribute('data-nohl');
      t.classList.toggle('hl',!!dark);
    });
  }
  var orig=window.show;
  if(typeof orig==='function') window.show=function(){ var rv=orig.apply(this,arguments); setTimeout(function(){ try{run();}catch(e){} },60); return rv; };
  window.addEventListener('load',function(){ setTimeout(function(){ try{run();}catch(e){} },300); });
  window.__halo=run;
})();
