(function(){
  var box=document.getElementById('buscador');if(!box)return;
  var input=box.querySelector('input'),list=box.querySelector('.bus-res'),status=box.querySelector('.bus-status');
  var data=null,loading=false,active=-1,shown=[];
  function norm(s){return (s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');}
  var TIPO={river:'Río',lake:'Lago',country:'País',capital:'Capital',sea:'Mar',mountain:'Cordillera',peak:'Pico',plain:'Llanura',region:'Región',feature:'Accidente',cape:'Cabo',gulf:'Golfo',strait:'Estrecho',island:'Isla',peninsula:'Península',prov:'Provincia',ccaa:'Comunidad autónoma',capprov:'Capital de provincia',capccaa:'Capital de comunidad',hill:'Colina',estado:'Estado',capestado:'Capital de estado',clima:'Clima',vertiente:'Vertiente',bioma:'Región natural'};
  var elems=[],titulos={},pend=[];
  function load(cb){
    if(data){cb();return;}
    pend.push(cb);
    if(loading)return;loading=true;
    var pe=fetch('buscador-elementos.json?v=20261222').then(function(r){return r.json();}).catch(function(){return [];});
    var pd=fetch('buscador-home.json?v=20261222').then(function(r){return r.json();});
    Promise.all([pd,pe]).then(function(rs){
      var PX=document.body.getAttribute('data-pais');if(PX){rs[0]=rs[0].filter(function(e){return e.u.indexOf(PX+'/')===0;});rs[1]=rs[1].filter(function(x){return (x[2]||'').indexOf(PX)===0;});}
      data=rs[0].map(function(e){e._t=norm(e.t);e._d=norm(e.d);e._k=norm(e.k);e._c=norm(e.c);titulos[e.u]=e.t.split(' — ')[0];return e;});
      elems=rs[1].map(function(x){return {n:x[0],tp:x[1],p:x[2],_n:norm(x[0]),_l:norm(TIPO[x[1]]||'')};});
      var q=pend;pend=[];q.forEach(function(f){f();});
    }).catch(function(){loading=false;});
  }
  var SYN={rio:'hidrografia',lago:'hidrografia',cuenca:'hidrografia',cordillera:'relieve',sierra:'relieve',costa:'costeros',montana:'relieve',hueso:'esqueletico',musculo:'muscular',cerebro:'nervioso',ojo:'vista',oreja:'oido',lengua:'gusto',nariz:'olfato',piel:'tacto',digestion:'digestivo',respiracion:'respiratorio',pulmon:'respiratorio',riñon:'urinario',hormona:'endocrino',volcan:'geologico',terremoto:'geologico',sismo:'geologico',frontera:'politico',pais:'politico',capital:'politico'};
  function stem(w){return w.length>3?w.replace(/(es|s)$/,''):w;}
  function has(text,w){return new RegExp('(^|[^a-z0-9])'+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).test(text);}
  function score(e,words){
    var sc=0;
    for(var i=0;i<words.length;i++){
      var w=stem(words[i]),alts=[w];if(SYN[w])alts.push(SYN[w]);
      var best=0;
      for(var j=0;j<alts.length;j++){
        var a=alts[j],s=0;
        if(has(e._t,a))s=new RegExp('(^|[^a-z0-9])'+a+'([^a-z0-9]|$)').test(e._t)?14:10;else if(has(e._k,a))s=6;else if(has(e._c,a))s=3;else if(has(e._d,a))s=2;
        if(j>0&&s)s=Math.min(s,5);
        if(s>best)best=s;
      }
      if(!best)return 0;sc+=best;
    }
    return sc;
  }
  function elemRes(words){
    var out=[];
    elems.forEach(function(e){
      var r=0,hn=' '+e._n,hl=' '+e._l,ok=true;
      for(var i=0;i<words.length;i++){
        var w=stem(words[i]);
        if(w.length>3?hn.indexOf(' '+w)>-1:(hn+' ').indexOf(' '+w+' ')>-1){if(!(i===0&&e._n.indexOf(w)===0))r=Math.max(r,1);}
        else if(hl.indexOf(' '+w)>-1)r=Math.max(r,2);
        else{ok=false;break;}
      }
      if(ok)out.push([r,e]);
    });
    out.sort(function(a,b){return a[0]-b[0]||a[1]._n.length-b[1]._n.length||a[1].n.localeCompare(b[1].n,'es');});
    return out.map(function(x){return x[1];});
  }
  function esc(s){return s.replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function render(){
    var q=norm(input.value).trim();
    list.innerHTML='';active=-1;shown=[];
    if(q.length<2){list.hidden=true;status.textContent='';input.setAttribute('aria-expanded','false');return;}
    var STOP={de:1,del:1,la:1,las:1,el:1,los:1,en:1,y:1,e:1,un:1,una:1,con:1,por:1,para:1,al:1,que:1,mapa:1,mapas:1};
    var words=q.split(/\s+/).filter(function(w){return w.length>1&&!STOP[w];});
    if(!words.length)words=q.split(/\s+/).filter(function(w){return w.length>1;});
    var res=[];
    data.forEach(function(e){var s=score(e,words);if(s)res.push([s,e]);});
    res.sort(function(a,b){return b[0]-a[0]||a[1].t.localeCompare(b[1].t,'es');});
    var pg=res.map(function(r){return r[1];}),el=elemRes(words);
    var nEl=Math.min(el.length,pg.length?4:8),nPg=Math.min(pg.length,8-nEl);
    shown=pg.slice(0,nPg).map(function(e){return {u:e.u,t:e.t,c:e.c};}).concat(el.slice(0,nEl).map(function(e){
      return {u:e.p+'.html?b='+encodeURIComponent(e.n)+'&t='+e.tp,t:e.n,c:(TIPO[e.tp]||'')+' · '+(titulos[e.p+'.html']||'')};
    }));
    var total=pg.length+el.length;
    if(!shown.length){list.innerHTML='<li class="bus-vacio">No encuentro nada con «'+esc(input.value.trim())+'». Prueba con otra palabra: '+(document.body.getAttribute('data-pais')?'un río, un estado, un clima…':'un país, un órgano, una época…')+'</li>';}
    else shown.forEach(function(e,i){
      var li=document.createElement('li');li.setAttribute('role','option');li.id='bus-o'+i;
      li.innerHTML='<a href="'+e.u+'"><span class="bus-t">'+esc(e.t)+'</span><span class="bus-c">'+esc(e.c)+'</span></a>';
      list.appendChild(li);
    });
    list.hidden=false;input.setAttribute('aria-expanded','true');
    status.textContent=shown.length?(total+' resultado'+(total===1?'':'s')):'Sin resultados';
  }
  function setActive(n){
    var items=list.querySelectorAll('li[role=option]');if(!items.length)return;
    if(active>-1)items[active].classList.remove('on');
    active=(n+items.length)%items.length;items[active].classList.add('on');
    input.setAttribute('aria-activedescendant',items[active].id);
  }
  input.addEventListener('focus',function(){load(function(){});});
  input.addEventListener('input',function(){load(render);});
  input.addEventListener('keydown',function(ev){
    if(ev.key==='ArrowDown'){ev.preventDefault();setActive(active+1);}
    else if(ev.key==='ArrowUp'){ev.preventDefault();setActive(active-1);}
    else if(ev.key==='Enter'){var a=list.querySelector('li.on a')||(shown.length?list.querySelector('li[role=option] a'):null);if(a){ev.preventDefault();location.href=a.getAttribute('href');}}
    else if(ev.key==='Escape'){list.hidden=true;input.setAttribute('aria-expanded','false');}
  });
  document.addEventListener('click',function(ev){if(!box.contains(ev.target)){list.hidden=true;input.setAttribute('aria-expanded','false');}});
})();
