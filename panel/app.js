'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var S = { mode: null, host: '', token: '', range: 30, view: 'day', csv: null, data: null, demo: false };

  // ---------- almacenamiento local (puede fallar: modo privado, etc.) ----------
  function lsGet(k, d) { try { var v = localStorage.getItem('gcp.' + k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem('gcp.' + k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem('gcp.' + k); } catch (e) {} }
  function getNotes() { try { return JSON.parse(lsGet('notes', '[]')); } catch (e) { return []; } }
  function getGroups() {
    return lsGet('groups', '').split('\n').map(function (l) {
      var i = l.indexOf('='); if (i < 1) return null;
      return { name: l.slice(0, i).trim(), match: l.slice(i + 1).trim().toLowerCase() };
    }).filter(function (g) { return g && g.name && g.match; });
  }

  // ---------- utilidades ----------
  var MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function parseDay(s) { var p = s.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function addDays(d, n) { return new Date(d.getTime() + n * 86400000); }
  var DIA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  function fmtDayW(s) { return DIA[parseDay(s).getUTCDay()] + ' ' + fmtDay(s); }
  function fmtDay(s) { var d = parseDay(s); return d.getUTCDate() + ' ' + MES[d.getUTCMonth()]; }
  function fmtN(n) { return Math.round(n).toLocaleString('es-ES'); }
  function mondayOf(s) { var d = parseDay(s); var w = (d.getUTCDay() + 6) % 7; return iso(addDays(d, -w)); }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  var regionNames = null;
  try { regionNames = new Intl.DisplayNames(['es'], { type: 'region' }); } catch (e) {}
  function country(code, name) {
    if (code && /^[A-Za-z]{2}$/.test(code) && regionNames) { try { return regionNames.of(code.toUpperCase()); } catch (e) {} }
    return name || code || 'Desconocido';
  }
  function setMsg(t) { $('msg').textContent = t || ''; }

  // ---------- API de GoatCounter ----------
  function apiUrl(path, params) {
    var q = Object.keys(params || {}).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    return 'https://' + S.host + '/api/v0/' + path + (q ? '?' + q : '');
  }
  async function api(path, params, tries) {
    tries = tries || 0; var r;
    try { r = await fetch(apiUrl(path, params), { headers: { Authorization: 'Bearer ' + S.token } }); }
    catch (e) {
      if (tries < 2) { await sleep(1200 * (tries + 1)); return api(path, params, tries + 1); }
      var err = new Error('No he podido contactar con ' + S.host + ' (' + path + '). Comprueba tu conexión e inténtalo de nuevo con «Actualizar». Si se repite siempre, tu GoatCounter puede no permitir peticiones desde esta página.');
      err.net = true; throw err;
    }
    if (r.status === 401 || r.status === 403) throw new Error('La clave no es válida o no tiene permiso de lectura.');
    if (r.status === 429) { if (tries < 4) { await sleep(1500); return api(path, params, tries + 1); } throw new Error('GoatCounter pide esperar un poco (demasiadas peticiones). Prueba de nuevo en un minuto.'); }
    if (!r.ok) throw new Error('GoatCounter respondió con el error ' + r.status + ' en ' + path + '.');
    return r.json();
  }
  async function loadApi() {
    var end = new Date(); end = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
    var start = addDays(end, -(S.range - 1));
    var pstart = addDays(start, -S.range), pend = addDays(start, -1);
    function R(a, b) { return { start: iso(a) + 'T00:00:00Z', end: iso(b) + 'T23:59:59Z' }; }
    var cur = R(start, end), prv = R(pstart, pend);
    var out = {};
    var tot = await api('stats/total', cur); await sleep(300);
    out.days = fillDays(start, end, (tot.stats || []).map(function (s) { return [s.day.slice(0, 10), s.daily != null ? s.daily : sum(s.hourly || [])]; }));
    out.hours = [];
    (tot.stats || []).forEach(function (s) { if (s.hourly && s.hourly.length === 24) s.hourly.forEach(function (n, hh) { out.hours.push({ day: s.day.slice(0, 10), h: hh, n: n || 0 }); }); });
    var ptot = { stats: [] }; try { ptot = await api('stats/total', prv); } catch (e) { if (/clave/.test(e.message)) throw e; } await sleep(300);
    out.prevTotal = sum((ptot.stats || []).map(function (s) { return s.daily != null ? s.daily : sum(s.hourly || []); }));
    out.warn = [];
    async function soft(name, fn) { try { return await fn(); } catch (e) { if (/clave/.test(e.message)) throw e; out.warn.push(name); return null; } }
    var h = await soft('páginas', function () { return api('stats/hits', Object.assign({ limit: 100 }, cur)); }); await sleep(300);
    out.pages = h ? (h.hits || []).filter(function (x) { return !x.event; }).map(function (x) { return { path: x.path, title: x.title, count: x.count }; }) : [];
    var pages = [['toprefs', 'refs', 'orígenes'], ['locations', 'locs', 'países'], ['browsers', 'browsers', 'navegadores'], ['systems', 'systems', 'sistemas']];
    for (var i = 0; i < pages.length; i++) {
      var d = await soft(pages[i][2], function () { return api('stats/' + pages[i][0], Object.assign({ limit: 15 }, cur)); }); await sleep(300);
      out[pages[i][1]] = d ? (d.stats || []).map(function (x) { return { id: x.id, name: x.name, count: x.count }; }) : [];
    }
    out.locs = out.locs.map(function (x) { return { name: country(x.id, x.name), count: x.count }; });
    return out;
  }
  function fillDays(start, end, pairs) {
    var m = {}; pairs.forEach(function (p) { m[p[0]] = (m[p[0]] || 0) + p[1]; });
    var out = [];
    for (var d = start; d <= end; d = addDays(d, 1)) { var k = iso(d); out.push({ day: k, n: m[k] || 0 }); }
    return out;
  }

  // ---------- CSV ----------
  function parseCsv(text) {
    var rows = [], row = [], f = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
      else if (c !== '\r') f += c;
    }
    if (f.length || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  function loadCsvText(text) {
    var rows = parseCsv(text);
    if (rows.length < 2) throw new Error('El archivo parece vacío.');
    var head = rows[0].map(function (h) { return h.replace(/^\d+/, '').trim().toLowerCase(); });
    var ix = function (n) { return head.indexOf(n); };
    var iDate = ix('date'), iPath = ix('path'), iRef = ix('referrer'), iLoc = ix('location'), iBot = ix('bot'), iEv = ix('event'), iTitle = ix('title');
    if (iDate < 0 || iPath < 0) throw new Error('No reconozco este CSV. Debe ser el que se descarga en Ajustes → Exportar de GoatCounter.');
    var hits = [];
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i]; if (r.length < head.length - 1) continue;
      if (iBot >= 0 && r[iBot] && r[iBot] !== '0') continue;
      if (iEv >= 0 && (r[iEv] === 'true' || r[iEv] === 'TRUE' || r[iEv] === '1')) continue;
      var dt = new Date(r[iDate]); hits.push({ day: (r[iDate] || '').slice(0, 10), hour: isNaN(dt) ? null : dt.getHours(), path: r[iPath], title: iTitle >= 0 ? r[iTitle] : '', ref: iRef >= 0 ? r[iRef] : '', loc: iLoc >= 0 ? r[iLoc] : '' });
    }
    if (!hits.length) throw new Error('El CSV no contiene visitas.');
    S.csv = hits;
  }
  function refHost(r) {
    if (!r) return 'Directo / desconocido';
    var m = r.match(/^(?:https?:\/\/)?([^\/?#]+)/i); return m ? m[1].replace(/^www\./, '') : r;
  }
  function loadFromCsv() {
    var all = S.csv, last = all.reduce(function (m, h) { return h.day > m ? h.day : m; }, '0000');
    var end = parseDay(last), start = addDays(end, -(S.range - 1));
    var pstart = addDays(start, -S.range), s = iso(start), e = iso(end), ps = iso(pstart), pe = iso(addDays(start, -1));
    var cur = all.filter(function (h) { return h.day >= s && h.day <= e; });
    var out = { days: fillDays(start, end, cur.map(function (h) { return [h.day, 1]; })) };
    out.prevTotal = all.filter(function (h) { return h.day >= ps && h.day <= pe; }).length;
    var hm = {}; cur.forEach(function (h) { var k = h.day + '|' + (h.hour == null ? -1 : h.hour); hm[k] = (hm[k] || 0) + 1; });
    out.hours = Object.keys(hm).filter(function (k) { return k.split('|')[1] !== '-1'; }).sort().map(function (k) { var p = k.split('|'); return { day: p[0], h: +p[1], n: hm[k] }; });
    function tally(f) {
      var m = {}; cur.forEach(function (h) { var k = f(h); m[k] = (m[k] || 0) + 1; });
      return Object.keys(m).map(function (k) { return { name: k, count: m[k] }; }).sort(function (a, b) { return b.count - a.count; }).slice(0, 15);
    }
    out.pages = tally(function (h) { return h.path; }).map(function (x) { return { path: x.name, count: x.count }; });
    out.refs = tally(function (h) { return refHost(h.ref); });
    out.locs = tally(function (h) { return h.loc || '?'; }).map(function (x) { return { name: country(x.name, x.name === '?' ? 'Desconocido' : x.name), count: x.count }; });
    out.browsers = null; out.systems = null;
    return out;
  }

  // ---------- datos de ejemplo ----------
  function demoData() {
    var end = new Date(); end = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
    var start = addDays(end, -(S.range - 1)), seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var days = [], k = 0;
    for (var d = start; d <= end; d = addDays(d, 1), k++) {
      var wd = d.getUTCDay(), base = (wd === 0 || wd === 6) ? 70 : 230;
      var n = Math.round(base * (0.8 + k / (S.range * 2.5)) * (0.6 + rnd() * 0.8));
      if (k === Math.floor(S.range * 0.55)) n *= 2.4;
      days.push({ day: iso(d), n: Math.round(n) });
    }
    var prof = [1,1,1,1,1,2,3,6,9,10,10,9,8,7,7,6,5,5,6,7,6,4,3,2], ps = sum(prof), hours = [];
    days.forEach(function (x) { prof.forEach(function (w, hh) { hours.push({ day: x.day, h: hh, n: Math.round(x.n * w / ps * (0.7 + rnd() * 0.6)) }); }); });
    var tot = sum(days.map(function (x) { return x.n; }));
    function split(list) { var w = list.map(function (x) { return x[1]; }), s = sum(w); return list.map(function (x) { return { name: x[0], count: Math.round(tot * x[1] / s) }; }); }
    return {
      days: days, hours: hours, prevTotal: Math.round(tot * 0.72),
      pages: split([['/', 30], ['/europa-politico.html', 11], ['/europa-fisico.html', 9], ['/espana-fisico.html', 8], ['/ayuda.html', 7], ['/geografia.html', 6], ['/espana-politico.html', 6], ['/america-fisico.html', 4], ['/africa-politico.html', 3]]).map(function (x) { return { path: x.name, count: x.count }; }),
      refs: split([['Directo / desconocido', 22], ['chatgpt.com', 16], ['google.com', 3], ['aula-virtual.ejemplo.org', 2], ['bing.com', 1]]),
      locs: split([['España', 84], ['Argentina', 4], ['Perú', 2], ['Estados Unidos', 2], ['México', 2]]),
      browsers: split([['Chrome', 73], ['Safari', 23], ['Firefox', 4]]),
      systems: split([['Windows', 45], ['Android', 22], ['iOS', 17], ['macOS', 11], ['Linux', 4], ['Chrome OS', 1]])
    };
  }

  // ---------- pintado ----------
  function bars(host, list, opts) {
    host.textContent = '';
    if (!list || !list.length) { host.appendChild(el('p', 'muted small', list === null ? 'Solo disponible conectando con la API.' : 'Sin datos en este periodo.')); return; }
    var max = Math.max.apply(null, list.map(function (x) { return x.count; })) || 1, total = sum(list.map(function (x) { return x.count; }));
    var wrap = el('div', 'rows');
    list.slice(0, opts && opts.n || 8).forEach(function (x) {
      var r = el('div', 'r'); r.style.setProperty('--w', (x.count / max * 100) + '%');
      var lab = el('span', null, x.name || 'Directo / desconocido'); lab.title = lab.textContent;
      var val = el('b', null, fmtN(x.count) + (opts && opts.pct ? ' · ' + Math.round(x.count / total * 100) + '%' : ''));
      r.appendChild(lab); r.appendChild(val); wrap.appendChild(r);
    });
    host.appendChild(wrap);
  }
  function groupPages(pages) {
    var g = getGroups(); if (!g.length) return pages.map(function (p) { return { name: p.path, count: p.count }; });
    var m = {};
    pages.forEach(function (p) {
      var lp = (p.path || '').toLowerCase(), name = p.path;
      for (var i = 0; i < g.length; i++) if (lp.indexOf(g[i].match) >= 0) { name = g[i].name; break; }
      m[name] = (m[name] || 0) + p.count;
    });
    return Object.keys(m).map(function (k) { return { name: k, count: m[k] }; }).sort(function (a, b) { return b.count - a.count; });
  }
  function delta(cur, prev) {
    if (!prev) return el('div', 'd muted', 'sin periodo anterior');
    var p = (cur - prev) / prev * 100, d = el('div', 'd ' + (p >= 0 ? 'up' : 'down'), (p >= 0 ? '▲ ' : '▼ ') + Math.abs(Math.round(p)) + ' % vs periodo anterior');
    return d;
  }
  function kpi(v, l, extra) { var k = el('div', 'kpi'); k.appendChild(el('div', 'v', v)); k.appendChild(el('div', 'l', l)); if (extra) k.appendChild(extra); return k; }
  function renderKpis(D) {
    var box = $('kpis'); box.textContent = '';
    var total = sum(D.days.map(function (x) { return x.n; })), n = D.days.length;
    var best = D.days.reduce(function (a, b) { return b.n > a.n ? b : a; }, D.days[0]);
    box.appendChild(kpi(fmtN(total), 'Visitas en ' + n + ' días', delta(total, D.prevTotal)));
    box.appendChild(kpi(fmtN(total / n), 'Media por día', delta(total / n, D.prevTotal / n)));
    box.appendChild(kpi(fmtN(best.n), 'Mejor día', el('div', 'd muted', fmtDayW(best.day))));
    var top = D.refs && D.refs.length ? D.refs.slice().sort(function (a, b) { return b.count - a.count; })[0] : null;
    var rt = D.refs ? sum(D.refs.map(function (x) { return x.count; })) : 0;
    box.appendChild(kpi(top ? (top.name || 'Directo / desconocido') : '—', 'Principal origen', top && rt ? el('div', 'd muted', Math.round(top.count / rt * 100) + ' % de las visitas con origen') : null));
  }
  function series(D) {
    if (S.view === 'hour' && D.hours && D.hours.length) return D.hours.map(function (x) { return { label: x.day, n: x.n, from: x.day, to: x.day, hour: x.h }; });
    if (S.view === 'day' || S.view === 'hour') return D.days.map(function (x) { return { label: x.day, n: x.n, from: x.day, to: x.day }; });
    var m = {}, order = [];
    D.days.forEach(function (x) { var k = mondayOf(x.day); if (!(k in m)) { m[k] = { label: k, n: 0, from: x.day, to: x.day }; order.push(k); } m[k].n += x.n; m[k].to = x.day; });
    return order.map(function (k) { return m[k]; });
  }
  function niceMax(v) { var raw = (v || 1) / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p * 4; }
  function renderChart(D) {
    var host = $('chart'); host.textContent = '';
    var pts = series(D), W = Math.max(300, Math.round(host.clientWidth || 800)), H = 260, L = 44, R = 10, T = 12, B = 28, pw = W - L - R, ph = H - T - B;
    var ymax = niceMax(Math.max.apply(null, pts.map(function (p) { return p.n; })) * 1.05);
    var NS = 'http://www.w3.org/2000/svg';
    function s(tag, a) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); return e; }
    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img' });
    var css = getComputedStyle(document.documentElement), col = function (v) { return css.getPropertyValue(v).trim(); };
    var ink = col('--muted'), line = col('--line'), acc = col('--accent'), acc2 = col('--accent2'), bar = col('--bar');
    for (var i = 0; i <= 4; i++) {
      var y = T + ph - ph * i / 4;
      svg.appendChild(s('line', { x1: L, x2: W - R, y1: y, y2: y, stroke: line, 'stroke-width': 1 }));
      var t = s('text', { x: L - 6, y: y + 4, 'text-anchor': 'end', fill: ink, 'font-size': 11 }); t.textContent = fmtN(ymax * i / 4); svg.appendChild(t);
    }
    var step = pw / pts.length, bw = Math.max(1, step * 0.72);
    pts.forEach(function (p, i) {
      var h = ph * p.n / ymax;
      svg.appendChild(s('rect', { x: L + i * step + (step - bw) / 2, y: T + ph - h, width: bw, height: Math.max(h, 0), fill: bar, rx: 1.5 }));
    });
    var isH = pts.length && pts[0].hour != null, every = isH ? Math.ceil(pts.length / 24 / 7) * 24 : Math.ceil(pts.length / 7);
    pts.forEach(function (p, i) {
      if (i % every) return;
      var t = s('text', { x: L + i * step + step / 2, y: H - 8, 'text-anchor': 'middle', fill: ink, 'font-size': 11 }); t.textContent = (S.view !== 'week' && pw / Math.ceil(pts.length / every) >= 64) ? fmtDayW(p.label) : fmtDay(p.label); svg.appendChild(t);
    });
    if (S.view === 'day' && !isH && pts.length >= 7) {
      var d = '';
      pts.forEach(function (p, i) {
        var a = Math.max(0, i - 6), avg = sum(pts.slice(a, i + 1).map(function (q) { return q.n; })) / (i - a + 1);
        d += (i ? 'L' : 'M') + (L + i * step + step / 2).toFixed(1) + ' ' + (T + ph - ph * avg / ymax).toFixed(1);
      });
      svg.appendChild(s('path', { d: d, fill: 'none', stroke: acc, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
    }
    var days = D.days.map(function (x) { return x.day; });
    getNotes().forEach(function (n) {
      var idx = -1; pts.forEach(function (p, i) { if (n.d >= p.from && n.d <= p.to && (idx < 0 || !isH)) idx = i; });
      if (idx < 0) return;
      var x = L + idx * step + step / 2;
      svg.appendChild(s('line', { x1: x, x2: x, y1: T, y2: T + ph, stroke: acc2, 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }));
      var t = s('text', { x: x + (x > W - 140 ? -4 : 4), y: T + 11, fill: acc2, 'font-size': 11, 'font-weight': 700, 'text-anchor': x > W - 140 ? 'end' : 'start' });
      t.textContent = n.t; svg.appendChild(t);
    });
    host.appendChild(svg);
    var tip = el('div', 'tip'); tip.hidden = true; host.appendChild(tip);
    svg.addEventListener('mousemove', function (ev) {
      var r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W, i = Math.floor((x - L) / step);
      if (i < 0 || i >= pts.length) { tip.hidden = true; return; }
      var p = pts[i];
      tip.textContent = (p.hour != null ? fmtDayW(p.from) + ', ' + pad(p.hour) + ':00' : S.view === 'day' ? fmtDayW(p.from) : fmtDay(p.from) + ' – ' + fmtDay(p.to)) + ': ' + fmtN(p.n) + ' visitas';
      tip.hidden = false; tip.style.left = Math.min(ev.clientX - r.left + 12, r.width - 180) + 'px'; tip.style.top = '4px';
    });
    svg.addEventListener('mouseleave', function () { tip.hidden = true; });
    $('chart-hint').textContent = isH ? 'Cada barra es una hora. Las horas son las de la zona horaria configurada en tu GoatCounter.' : S.view === 'hour' ? 'No hay datos por hora disponibles para este origen; se muestra por día.' : S.view === 'day' ? 'Barras: visitas por día. Línea: media de los últimos 7 días.' : 'Cada barra es una semana natural (lunes a domingo).';
  }
  function renderHours(D) {
    var host = $('hours'); host.textContent = '';
    if (!D.hours || !D.hours.length) { host.appendChild(el('p', 'muted small', 'Sin datos por hora para este origen.')); $('hours-hint').textContent = ''; return; }
    var tot = new Array(24).fill(0), nd = D.days.length;
    D.hours.forEach(function (x) { tot[x.h] += x.n; });
    var avg = tot.map(function (v) { return v / nd; }), peak = avg.indexOf(Math.max.apply(null, avg));
    var W = Math.max(300, Math.round(host.clientWidth || 800)), H = 200, L = 44, R = 10, T = 10, B = 26, pw = W - L - R, ph = H - T - B;
    var ymax = niceMax(Math.max.apply(null, avg) * 1.05), NS = 'http://www.w3.org/2000/svg';
    function s(tag, at) { var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); return e; }
    var css = getComputedStyle(document.documentElement), col = function (v) { return css.getPropertyValue(v).trim(); };
    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img' });
    for (var i = 0; i <= 4; i++) {
      var y = T + ph - ph * i / 4;
      svg.appendChild(s('line', { x1: L, x2: W - R, y1: y, y2: y, stroke: col('--line'), 'stroke-width': 1 }));
      var t = s('text', { x: L - 6, y: y + 4, 'text-anchor': 'end', fill: col('--muted'), 'font-size': 11 }); t.textContent = fmtN(ymax * i / 4); svg.appendChild(t);
    }
    var step = pw / 24, bw = step * 0.72;
    avg.forEach(function (v, hh) {
      var bh = ph * v / ymax, x = L + hh * step + (step - bw) / 2;
      var r = s('rect', { x: x, y: T + ph - bh, width: bw, height: bh, fill: hh === peak ? col('--accent') : col('--bar'), rx: 1.5 });
      var tt = s('title', {}); tt.textContent = pad(hh) + ':00 – ' + pad(hh) + ':59 · media ' + fmtN(v) + ' visitas/día · total ' + fmtN(tot[hh]); r.appendChild(tt); svg.appendChild(r);
      if (hh % 3 === 0) { var l = s('text', { x: L + hh * step + step / 2, y: H - 8, 'text-anchor': 'middle', fill: col('--muted'), 'font-size': 11 }); l.textContent = pad(hh); svg.appendChild(l); }
    });
    host.appendChild(svg);
    var top3 = avg.map(function (v, hh) { return [v, hh]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, 3).map(function (x) { return pad(x[1]) + ':00'; });
    $('hours-hint').textContent = 'Media de visitas por día en cada hora. Horas punta: ' + top3.join(', ') + '. Zona horaria de tu GoatCounter.';
  }
  function render() {
    var D = S.data; if (!D) return;
    $('src').textContent = S.demo ? 'Datos de ejemplo' : S.mode === 'csv' ? 'Datos del CSV' : S.host + (D.warn && D.warn.length ? ' · no se pudo cargar: ' + D.warn.join(', ') + ' (pulsa Actualizar)' : '');
    renderKpis(D); renderChart(D); renderHours(D);
    bars($('pages'), groupPages(D.pages), { n: 10 });
    bars($('refs'), D.refs, { pct: true });
    bars($('locs'), D.locs, { pct: true });
    var dev = D.browsers === null ? null : D.browsers.map(function (x) { return { name: x.name, count: x.count }; }).concat((D.systems || []).map(function (x) { return { name: x.name, count: x.count }; }));
    var host = $('devs'); host.textContent = '';
    if (D.browsers === null) bars(host, null);
    else {
      var a = el('div'), b = el('div'); b.style.marginTop = '14px';
      a.appendChild(el('p', 'muted small', 'Navegadores')); b.appendChild(el('p', 'muted small', 'Sistemas'));
      var ha = el('div'), hb = el('div'); a.appendChild(ha); b.appendChild(hb); host.appendChild(a); host.appendChild(b);
      bars(ha, D.browsers, { pct: true, n: 5 }); bars(hb, D.systems, { pct: true, n: 6 });
    }
  }

  // ---------- flujo ----------
  function show(connected) {
    $('connect').hidden = connected; $('dash').hidden = !connected;
    $('btn-refresh').hidden = !connected || S.mode === 'csv' || S.demo; $('btn-disconnect').hidden = !connected;
  }
  async function reload() {
    try {
      $('src').textContent = 'Cargando…';
      S.data = S.demo ? demoData() : S.mode === 'csv' ? loadFromCsv() : await loadApi();
      show(true); render();
    } catch (e) {
      if (!$('connect').hidden || !S.data) { show(false); setMsg(e.message); } else { $('src').textContent = e.message; }
    }
  }
  function normHost(v) {
    v = v.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    return v.indexOf('.') < 0 ? v + '.goatcounter.com' : v;
  }
  $('form-connect').addEventListener('submit', async function (ev) {
    ev.preventDefault(); setMsg('');
    S.host = normHost($('in-site').value); S.token = $('in-token').value.trim(); S.mode = 'api'; S.demo = false;
    await reload();
    if (S.data && !$('dash').hidden) { lsSet('host', S.host); lsSet('token', S.token); }
  });
  $('btn-demo').addEventListener('click', function () { S.demo = true; S.mode = 'demo'; reload(); });
  $('in-csv').addEventListener('change', function (ev) {
    var f = ev.target.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () { try { loadCsvText(String(rd.result)); S.mode = 'csv'; S.demo = false; reload(); } catch (e) { setMsg(e.message); } };
    rd.readAsText(f);
  });
  $('btn-disconnect').addEventListener('click', function () { lsDel('host'); lsDel('token'); S.data = null; S.csv = null; S.demo = false; $('in-token').value = ''; show(false); });
  $('btn-refresh').addEventListener('click', reload);
  $('seg-range').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return; S.range = +b.dataset.d;
    [].forEach.call($('seg-range').children, function (x) { x.classList.toggle('on', x === b); }); reload();
  });
  $('seg-view').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return; S.view = b.dataset.v;
    [].forEach.call($('seg-view').children, function (x) { x.classList.toggle('on', x === b); }); if (S.data) renderChart(S.data);
  });

  // notas
  function drawNotes() {
    var ul = $('note-list'); ul.textContent = '';
    getNotes().sort(function (a, b) { return a.d < b.d ? -1 : 1; }).forEach(function (n, i, arr) {
      var li = el('li'); li.appendChild(el('span', null, fmtDayW(n.d) + ' · ' + n.t));
      var x = el('button', 'ghost', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Borrar');
      x.addEventListener('click', function () { var all = getNotes().filter(function (q) { return !(q.d === n.d && q.t === n.t); }); lsSet('notes', JSON.stringify(all)); drawNotes(); if (S.data) renderChart(S.data); });
      li.appendChild(x); ul.appendChild(li);
    });
  }
  $('btn-note').addEventListener('click', function () { $('note-date').value = iso(new Date()); drawNotes(); $('dlg-note').showModal(); });
  $('form-note').addEventListener('submit', function (ev) {
    if (ev.submitter && ev.submitter.value === 'ok') {
      var n = getNotes(); n.push({ d: $('note-date').value, t: $('note-text').value.trim() }); lsSet('notes', JSON.stringify(n));
      $('note-text').value = ''; if (S.data) renderChart(S.data);
    }
  });
  $('btn-groups').addEventListener('click', function () { $('groups-text').value = lsGet('groups', ''); $('dlg-groups').showModal(); });
  $('form-groups').addEventListener('submit', function (ev) {
    if (ev.submitter && ev.submitter.value === 'ok') { lsSet('groups', $('groups-text').value); setTimeout(render, 0); }
  });

  // arranque
  var h = lsGet('host', ''), t = lsGet('token', '');
  if (h && t) { S.host = h; S.token = t; S.mode = 'api'; $('in-site').value = h; reload(); }
  var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (S.data) { renderChart(S.data); renderHours(S.data); } }, 150); });
  window.__gcp = { S: S, loadCsvText: loadCsvText, reload: reload };
})();
