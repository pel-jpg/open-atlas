/* Atlas Abierto — recuerda el país elegido durante la visita (solo en esta pestaña, sin cookies) y adapta el menú de las páginas comunes. */
(function(){
  var P='pais',mx=/\/mexico\//.test(location.pathname),root=!mx;
  function get(){try{return sessionStorage.getItem(P);}catch(e){return null;}}
  function set(v){try{sessionStorage.setItem(P,v);}catch(e){}}
  var f=location.pathname.split('/').pop()||'index.html';
  if(mx){set('mx');return;}
  if(['index.html','geografia.html','historia.html','ayuda.html'].indexOf(f)>-1){set('es');return;}
  document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('#paisList a');if(!a)return;set(/mexico\//.test(a.getAttribute('href'))?'mx':'es');});
  if(get()!=='mx')return;
  var map={'index.html':'mexico/','geografia.html':'mexico/geografia.html','historia.html':'mexico/historia.html','ayuda.html':'mexico/ayuda.html'};
  document.querySelectorAll('header a[href],footer a[href],.breadcrumb a[href]').forEach(function(a){
    if(a.closest('#paisList'))return;var h=a.getAttribute('href');if(map[h])a.setAttribute('href',map[h]);});
  var b=document.getElementById('paisBtn');if(b)b.textContent='México ▾';
  var l=document.getElementById('paisList');if(l)l.querySelectorAll('a').forEach(function(a){
    if(/mexico\//.test(a.getAttribute('href')))a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');});
})();
