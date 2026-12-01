/* Atlas Abierto · ajusta el mapa a la hoja al imprimir: se ve entero, sin recortes ni bandas */
(function(){
  var mq=window.matchMedia&&window.matchMedia('print');
  function frames(){return [].slice.call(document.querySelectorAll('.map-frame'));}
  function reset(){frames().forEach(function(f){
    ['width','height','margin','max-width'].forEach(function(p){f.style.removeProperty(p);});
    var s=f.querySelector('svg'); if(s){s.style.removeProperty('width');s.style.removeProperty('height');}
  });}
  /* medida declarada en el CSS de impresión (no depende de cómo esté repartido el espacio en ese instante) */
  function declared(el,prop,k){
    var val=null;
    function walk(rules){
      for(var i=0;i<rules.length;i++){
        var r=rules[i];
        if(r.cssRules&&(!r.media||/print/.test(r.media.mediaText))){ walk(r.cssRules); continue; }
        if(r.selectorText&&r.style&&r.style[prop]){
          var ok=false; try{ok=el.matches(r.selectorText);}catch(e){}
          if(ok){ var m=/^([\d.]+)(mm|px)$/.exec(r.style[prop].trim()); if(m) val=parseFloat(m[1])*(m[2]==='mm'?k:1); }
        }
      }
    }
    for(var s=0;s<document.styleSheets.length;s++){ try{ walk(document.styleSheets[s].cssRules); }catch(e){} }
    return val;
  }
  function fit(){
    reset();
    var pr=document.createElement('div'); pr.style.cssText='position:absolute;visibility:hidden;width:100mm;height:1px';
    document.body.appendChild(pr); var k=pr.getBoundingClientRect().width/100||3.7795; pr.remove(); /* px por mm en este contexto */
    frames().forEach(function(f){
      var r=f.getBoundingClientRect(); if(r.width<50||r.height<50) return;
      var s=f.querySelector('svg'); if(!s) return;
      var vb=(s.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);
      if(vb.length<4||!(vb[2]>0)||!(vb[3]>0)) return;
      var sr=s.getBoundingClientRect();
      var fw=declared(f,'width',k)||r.width, fh=declared(f,'height',k)||declared(s,'height',k)||r.height;
      if(sr.width>=fw-3&&sr.height<=fh+3) return; /* ya cabe sin recortes ni bandas */
      var a=vb[2]/vb[3];
      var dw=declared(f,'width',k)||declared(document.body,'width',k)||declared(document.documentElement,'width',k);
      var dh=declared(f,'height',k)||declared(s,'height',k);
      var W=dw||Math.min(r.width,(f.parentElement||f).getBoundingClientRect().width||r.width), H=(dh||r.height)-0.5*k;
      var w=Math.min(W,a*H), h=w/a;
      f.style.setProperty('width',(w/k)+'mm','important');
      f.style.setProperty('height',(h/k)+'mm','important');
      f.style.setProperty('margin','0 auto','important');
      s.style.setProperty('width','100%','important');
      s.style.setProperty('height','100%','important');
    });
  }
  function onChange(e){ (e.matches)?fit():reset(); }
  if(mq){ if(mq.addEventListener) mq.addEventListener('change',onChange); else if(mq.addListener) mq.addListener(onChange); }
})();
