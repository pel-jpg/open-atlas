/* Atlas Abierto · ajusta el mapa a la hoja al imprimir: se ve entero, sin recortes ni bandas */
(function(){
  var mq=window.matchMedia&&window.matchMedia('print');
  function frames(){return [].slice.call(document.querySelectorAll('.map-frame'));}
  function reset(){frames().forEach(function(f){
    ['width','height','margin','max-width'].forEach(function(p){f.style.removeProperty(p);});
    var s=f.querySelector('svg'); if(s){s.style.removeProperty('width');s.style.removeProperty('height');}
  });}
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
      if(sr.width>=r.width-3&&sr.height<=r.height+3) return; /* ya cabe sin recortes ni bandas */
      var a=vb[2]/vb[3];
      var W=Math.min(r.width,(f.parentElement||f).getBoundingClientRect().width||r.width), H=r.height-0.5*k;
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
