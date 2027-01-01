/* SGSW Attendance Analytics. Same formulas as the Power BI report. */
(function () {
'use strict';
var IX, DAY = {}, EMP = {}, MO = {}, DM = {}, DNAME = {};
window.SGSW = {
  index: function (x) { IX = x; },
  day: function (d, x) { DAY[d] = x; },
  emp: function (d, c, x) { EMP[d + '_' + c] = x; }
};
var S = { date: null, d: [], m: [], o: [], g: [], st: [] };
var view = { page: 'snapshot', slot: 0, drill: [], ndrill: [], sort: 0, desc: false, show: 200, find: '' };
var PAGES = { snapshot: 'Daily snapshot', timein: 'Time-in slots, designation', employees: 'Employee attendance' };
var SLOTS = ['Till 10:40 AM', '10:41 - 11:30 AM', 'After 11:30 AM'];
var STAT = ['Attended', 'Late (after 10:40)', 'No time-out', 'On leave', 'Regularised', 'Not attended'];
var SER = [['on', 'On Time or Grace', '--on'], ['late', 'Late (after 10:40)', '--late'], ['lv', 'Leaves', '--lv'], ['abs', 'Absent', '--abs']];
var $ = function (q, r) { return (r || document).querySelector(q); };
var esc = function (t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
var num = function (v) { return v == null ? '–' : v.toLocaleString('en-US'); };
var div = function (a, b) { return b ? a / b : null; };
var pct = function (v) { return v == null ? '–' : (v * 100).toFixed(1); };
var K = function (v) { return v >= 1e4 ? Math.round(v / 1e3) + 'K' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : String(v); };
var has = function (a, x) { return !a.length || a.indexOf(x) >= 0; };
var hhmm = function (t) { if (t < 0) return 'NA'; var h = Math.floor(t / 60), m = t % 60; return ('0' + (h % 12 || 12)).slice(-2) + ':' + ('0' + m).slice(-2) + (h < 12 ? ' AM' : ' PM'); };
var dt = function (d) { var p = d.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); };
var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var dlabel = function (d) { var x = dt(d); return x.getDate() + ' ' + MON[x.getMonth()] + ' ' + x.getFullYear(); };

function load(src) {
  return new Promise(function (ok, bad) {
    var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { bad(new Error(src)); }; document.head.appendChild(s);
  });
}
var pend = {};
function need(file) { return pend[file] || (pend[file] = load('data/' + file + '?v=' + IX.stamp).catch(function (e) { delete pend[file]; throw e; })); }

/* ---------- figures ---------- */
function prepDay(d) {
  var x = DAY[d]; if (x.ready) return; x.ready = 1; x.S = {}; x.T = {}; x.MO = {};
  x.s.forEach(function (r) { x.S[r[0]] = r; var m = IX.offices[r[0]][2]; (x.MO[m] = x.MO[m] || []).push(r[0]); });
  (x.t || []).forEach(function (r) { x.T[r[0]] = r; });
}
function offs(mandals) { var x = DAY[S.date], a = []; mandals.forEach(function (m) { (x.MO[m] || []).forEach(function (o) { if (has(S.o, IX.offices[o][0])) a.push(o); }); }); return a; }
function finish(r) { r.att = r.on + r.late; r.abs = Math.max(0, r.emp - r.att - r.lv); return r; }
// totals of some offices: the employee list when it covers all of them, otherwise SGSW's office totals
function byOffice(list) {
  var x = DAY[S.date], r = { sec: 0, ns: 0, emp: 0, on: 0, late: 0, lv: 0, reg: null, slot: null }, out = 0, full = list.length > 0;
  list.forEach(function (o) { var s = x.S[o]; r.sec += s[1]; r.ns += s[2]; r.emp += s[3]; r.on += s[4]; r.late += s[5]; out += s[6]; r.lv += s[7]; if (!x.T[o]) full = false; });
  r.slot = [r.on, r.late, 0]; r.no = Math.max(0, r.on + r.late - out);
  return finish(full ? useList(r, list) : r);
}
function useList(r, list) {
  var T = DAY[S.date].T; r.emp = r.on = r.late = r.no = r.lv = 0;
  list.forEach(function (o) { var t = T[o]; r.emp += t[1]; r.on += t[2] - t[3]; r.late += t[3]; r.no += t[4]; r.lv += t[5]; });
  return r;
}
function byDistrict(codes) {
  var x = DAY[S.date], r = { sec: 0, ns: 0, emp: 0, on: 0, late: 0, lv: 0, reg: 0, slot: [0, 0, 0] }, out = 0;
  codes.forEach(function (c) { var v = x.d[c]; if (!v) return;
    r.sec += v[0]; r.ns += v[1]; r.emp += v[2]; r.on += v[3] + v[4]; r.late += v[5] + v[6] + v[7]; out += v[8]; r.lv += v[9]; r.reg += v[10];
    r.slot[0] += v[3] + v[4]; r.slot[1] += v[5]; r.slot[2] += v[6] + v[7]; });
  r.no = Math.max(0, r.on + r.late - out);
  var all = []; codes.forEach(function (c) { (DM[c] || []).forEach(function (m) { all = all.concat(x.MO[m] || []); }); });
  if (all.length && all.every(function (o) { return x.T[o]; })) useList(r, all);
  return finish(r);
}
function selMandals(codes) { var a = []; codes.forEach(function (c) { (DM[c] || []).forEach(function (m) { if (has(S.m, m)) a.push(m); }); }); return a; }
function selDistricts() { return IX.districts.map(function (d) { return d[0]; }).filter(function (c) { return has(S.d, c); }); }
function detail() { return S.m.length || S.o.length; }
function total(codes) { return detail() ? byOffice(offs(selMandals(codes))) : byDistrict(codes); }
function loaded() { return Object.keys(IX.emp[S.date] || {}).map(Number); }

/* employees of the current selection */
function status(r) { var late = r[3] > 640, no = r[4] < 0;
  return r[3] >= 0 ? (late ? 'Late (after 10:40)' : 'Attended') + (no ? ', no time-out' : '') : r[5] ? 'On leave' : r[6] ? 'Regularised' : 'Not attended'; }
function inStatus(r, s) { return s === 0 ? r[3] >= 0 : s === 1 ? r[3] > 640 : s === 2 ? r[3] >= 0 && r[4] < 0 : s === 3 ? !!r[5] : s === 4 ? !!r[6] : r[3] < 0 && !r[5] && !r[6]; }
function needEmp(codes) { return Promise.all(codes.map(function (c) { return need('emp_' + S.date + '_' + c + '.js'); })); }
function people(codes, all) {
  var a = [];
  codes.forEach(function (c) { var e = EMP[S.date + '_' + c]; if (!e) return;
    e.r.forEach(function (r) { var o = IX.offices[r[0]], g = e.g[r[2]];
      if (!has(S.m, o[2]) || !has(S.o, o[0])) return;
      if (!all && (!has(S.g, g) || (S.st.length && !S.st.some(function (s) { return inStatus(r, s); })))) return;
      a.push({ r: r, g: g, o: o, m: IX.mandals[o[2]], n: r[1], st: status(r) }); }); });
  return a;
}

/* ---------- pieces ---------- */
function card(v, name, col) { return '<div class="card"' + (col ? ' style="--c:var(' + col + ')"' : '') + '><b>' + v + '</b><span>' + name + '</span></div>'; }
function tipAttr(t) { return ' data-tip="' + esc(t) + '"'; }
var LEG = '<div class="legend">' + SER.map(function (s) { return '<span><i style="background:var(' + s[2] + ')"></i>' + s[1] + '</span>'; }).join('') + '</div>';
function bars(rows, col, fmt, click) {
  var max = Math.max.apply(null, rows.map(function (r) { return r.v; }).concat(1e-9));
  return rows.map(function (r) { var t = click && r.k != null ? 'button' : 'div';
    return '<' + t + ' class="bar"' + (t === 'button' ? ' data-' + click + '="' + r.k + '"' : '') + tipAttr(r.t) + '><span>' + esc(r.n) + '</span><div class="one"><i style="width:' + (78 * r.v / max) + '%;background:var(' + col + ')"></i><em>' + fmt(r.v) + '</em></div></' + t + '>'; }).join('') || '<p class="msg">Nothing to show for this selection.</p>';
}

/* ---------- page 1 ---------- */
function snapshot(box) {
  var codes = selDistricts(), t = total(codes);
  var h = '<div class="cards">' + card(num(t.sec), 'SGSW count') + card(num(t.emp), 'Total Employees') + card(num(t.att), 'Attended', '--on') + card(num(t.on), 'On time (till 10:40)', '--on') + card(num(t.late), 'Late (after 10:40)', '--late') + card(num(t.lv), 'Leaves', '--lv') + card(num(t.abs), 'Absent', '--abs') + card(num(t.no), 'No Time-out', '--out') + card(num(t.reg), 'Regularised') + card(num(t.ns), 'SGSW Not Submitted') + '</div>' +
    '<div class="cards p">' + card(pct(div(t.att, t.emp)), 'Attended %', '--on') + card(pct(div(t.late, t.att)), 'Late % of Attended', '--late') + card(pct(div(t.abs, t.emp)), 'Absent %', '--abs') + card(pct(div(t.no, t.att)), 'No Time-out %', '--out') + card(pct(div(t.ns, t.sec)), 'SGSW Not Submitted %') + '</div>';
  var sum = SER.reduce(function (a, s) { return a + t[s[0]]; }, 0), R = 70, C = 2 * Math.PI * R, at = 0, arcs = '';
  SER.forEach(function (s) { var f = div(t[s[0]], sum) || 0, len = f * C; if (len > 0) arcs += '<circle r="' + R + '" cx="100" cy="100" fill="none" stroke="var(' + s[2] + ')" stroke-width="34" stroke-dasharray="' + Math.max(0.5, len - 2) + ' ' + C + '" stroke-dashoffset="' + (-at) + '" transform="rotate(-90 100 100)"' + tipAttr(s[1] + '\n' + num(t[s[0]]) + ' (' + pct(f) + '%)') + '/>'; at += len; });
  h += '<div class="row r1"><div class="panel"><h2>Attendance status</h2><p class="s">Employees in the current selection</p><div class="donut"><svg viewBox="0 0 200 200" role="img" aria-label="Attendance status; the same figures are listed below">' + arcs + '<text x="100" y="98" text-anchor="middle" font-size="25" font-weight="600">' + num(t.emp) + '</text><text x="100" y="117" text-anchor="middle" font-size="12">employees</text></svg><ul>' +
    SER.map(function (s) { return '<li><i style="background:var(' + s[2] + ')"></i>' + s[1] + '<b>' + num(t[s[0]]) + '</b><em>' + pct(div(t[s[0]], sum)) + '%</em></li>'; }).join('') + '</ul></div></div>';
  var rows = codes.map(function (c) { var r = total([c]); r.n = DNAME[c]; r.p = div(r.att, r.emp) || 0; return r; }).filter(function (r) { return r.emp; }).sort(function (a, b) { return b.p - a.p; });
  h += '<div class="panel"><h2>District comparison</h2><p class="s">Highest attended % first</p>' + LEG + '<div class="scroll">' + rows.map(function (r) { var tot = r.on + r.late + r.lv + r.abs;
    return '<div class="bar"' + tipAttr(r.n + '\nAttended ' + pct(r.p) + '%\n' + SER.map(function (s) { return s[1] + ': ' + num(r[s[0]]); }).join('\n')) + '><span>' + esc(r.n) + '</span><div class="stack">' + SER.map(function (s) { var f = r[s[0]] / tot; return '<i style="width:' + 100 * f + '%;background:var(' + s[2] + ')">' + (f > 0.085 ? num(r[s[0]]) : '') + '</i>'; }).join('') + '</div></div>'; }).join('') + '</div></div></div>';
  box.innerHTML = h;
}

/* ---------- page 2 ---------- */
// children of a drill path: districts, then mandals, then SGSW offices
function level(path) {
  var ds = selDistricts(), p = path.slice();
  if (!p.length && ds.length === 1) p = [ds[0]];
  if (p.length === 1) { var ms = selMandals([p[0]]); if (S.m.length && ms.length === 1) p.push(ms[0]); }
  if (!p.length) return { p: p, rows: ds.map(function (c) { var r = total([c]); r.k = c; r.n = DNAME[c]; return r; }) };
  if (p.length === 1) return { p: p, rows: selMandals([p[0]]).map(function (m) { var r = byOffice(offs([m])); r.k = m; r.n = IX.mandals[m][1]; return r; }) };
  return { p: p, rows: offs([p[1]]).map(function (o) { var r = byOffice([o]); r.n = IX.offices[o][1]; return r; }) };
}
function crumbs(p, key, first) {
  var b = ['<button data-' + key + 'up="0">' + first + '</button>'];
  if (p[0] != null) b.push('<button data-' + key + 'up="1">' + esc(DNAME[p[0]]) + '</button>');
  if (p[1] != null) b.push('<span>' + esc(IX.mandals[p[1]][1]) + '</span>');
  return '<div class="crumb">' + b.join('<span>›</span>') + '</div>';
}
function area(v, w) {
  var H = 270, top = 34, base = 232, pad = Math.min(90, w * 0.17), max = Math.max.apply(null, v.concat(1)), X = [pad, w / 2, w - pad], col = ['--on', '--late', '--abs'];
  var Y = v.map(function (n) { return base - (base - top) * n / max; }), pts = X.map(function (x, i) { return x + ',' + Y[i]; }).join(' ');
  return '<svg width="' + w + '" height="' + H + '" role="img" aria-label="' + SLOTS.map(function (s, i) { return s + ': ' + num(v[i]); }).join('; ') + '"><defs><linearGradient id="ga" gradientUnits="userSpaceOnUse" x1="' + X[0] + '" x2="' + X[2] + '">' + col.map(function (c, i) { return '<stop offset="' + i / 2 + '" stop-color="var(' + c + ')"/>'; }).join('') + '</linearGradient></defs>' +
    '<line x1="0" x2="' + w + '" y1="' + base + '" y2="' + base + '" stroke="#C8C6C4"/><polygon points="' + X[0] + ',' + base + ' ' + pts + ' ' + X[2] + ',' + base + '" fill="url(#ga)" opacity=".3"/><polyline points="' + pts + '" fill="none" stroke="url(#ga)" stroke-width="2.5"/>' +
    X.map(function (x, i) { return '<circle cx="' + x + '" cy="' + Y[i] + '" r="6" fill="var(' + col[i] + ')" stroke="#fff" stroke-width="2"/><text x="' + (x + (i === 1 ? 20 : 0)) + '" y="' + (Y[i] - 13) + '" text-anchor="middle" font-size="15" font-weight="600">' + K(v[i]) + '</text><text x="' + x + '" y="' + (base + 22) + '" text-anchor="middle" font-size="12">' + SLOTS[i] + '</text><rect class="hit" tabindex="0" role="button" aria-label="Show ' + SLOTS[i] + ' by district" data-slot="' + (i + 1) + '" x="' + (x - w / 6) + '" y="0" width="' + w / 3 + '" height="' + H + '" fill="transparent"' + tipAttr(SLOTS[i] + '\n' + num(v[i]) + ' employees\nClick for the breakdown') + '/>'; }).join('') + '</svg>';
}
function timein(box) {
  var codes = selDistricts(), t = total(codes), col = ['--on', '--late', '--abs'][view.slot - 1], L, N = level(view.ndrill), h;
  h = '<div class="row r2"><div class="panel"><h2>When employees marked time-in</h2><p class="s">' + (view.slot ? SLOTS[view.slot - 1] : 'Click a time slot to see its districts, mandals and SGSW') + '</p>';
  if (view.slot) { L = level(view.drill);
    h += crumbs(L.p, 's', 'All time slots') + '<div class="scroll">' + bars(L.rows.map(function (r) { var v = r.slot[view.slot - 1]; return { k: r.k, n: r.n, v: v, t: r.n + '\n' + SLOTS[view.slot - 1] + ': ' + num(v) }; }).filter(function (r) { return r.v; }).sort(function (a, b) { return b.v - a.v; }), col, num, 'sd') + '</div>';
    if (view.slot > 1 && L.p.length) h += '<p class="s">SGSW publishes the split at 11:30 AM only for whole districts, so mandals and SGSW show everyone after 10:40 under 10:41 - 11:30.</p>';
  } else h += '<div id="area"></div>' + (detail() ? '<p class="s">For a mandal or SGSW, everyone after 10:40 is shown under 10:41 - 11:30; SGSW publishes the later split only for whole districts.</p>' : '');
  h += '</div><div class="panel"><h2>Time-in but no time-out</h2><p class="s">Employees with no out-time. Click a bar for its mandals, then SGSW</p>' + crumbs(N.p, 'n', 'All districts') + '<div class="scroll">' +
    bars(N.rows.filter(function (r) { return r.no; }).sort(function (a, b) { return b.no - a.no; }).map(function (r) { return { k: r.k, n: r.n, v: r.no, t: r.n + '\nNo time-out: ' + num(r.no) + '\nNo time-out %: ' + pct(div(r.no, r.att)) }; }), '--out', num, 'nd') + '</div></div></div>' +
    '<div class="row r2"><div class="panel"><h2>Attended % by designation</h2><p class="s dn"></p><div class="scroll" id="ga1"></div></div><div class="panel"><h2>Absent % by designation</h2><p class="s dn"></p><div class="scroll" id="ga2"></div></div></div>';
  box.innerHTML = h;
  if ($('#area')) $('#area').innerHTML = area(t.slot, $('#area').clientWidth);
  var ec = loaded().filter(function (c) { return has(S.d, c); }), names = loaded().map(function (c) { return DNAME[c]; }).join(', ');
  var note = function (x) { document.querySelectorAll('.dn').forEach(function (e) { e.textContent = x; }); };
  if (!ec.length) { note('Employee lists are not available for this selection. Available: ' + (names || 'none')); return; }
  note('Loading…');
  return needEmp(ec).then(function () { if (!$('#ga1')) return;
    var G = {}, P = people(ec, true); P.forEach(function (p) { var g = G[p.g] = G[p.g] || { n: 0, a: 0, l: 0 }; g.n++; if (p.r[3] >= 0) g.a++; if (p.r[5]) g.l++; });
    var mk = function (f, lab) { return Object.keys(G).map(function (k) { var g = G[k], c = f(g); return { n: k, v: c / g.n, t: k + '\n' + lab + ': ' + num(c) + ' of ' + num(g.n) }; }).filter(function (r) { return r.v; }).sort(function (a, b) { return b.v - a.v; }); };
    var f = function (v) { return pct(v) + '%'; };
    note(P.length ? ec.map(function (c) { return DNAME[c]; }).join(', ') + ' employees; follows the filters above' : 'Employee lists are not available for this selection. Available: ' + names);
    $('#ga1').innerHTML = bars(mk(function (g) { return g.a; }, 'Attended'), '--on', f); $('#ga2').innerHTML = bars(mk(function (g) { return g.n - g.a - g.l; }, 'Absent'), '--abs', f); });
}

/* ---------- page 3 ---------- */
var COLS = ['District', 'Mandal', 'SGSW', 'Designation', 'Employee name', 'In time', 'Out time', 'Status'];
function cell(p, i) { return i === 0 ? DNAME[p.m[0]] : i === 1 ? p.m[1] : i === 2 ? p.o[1] : i === 3 ? p.g : i === 4 ? p.n : i === 5 ? hhmm(p.r[3]) : i === 6 ? hhmm(p.r[4]) : p.st; }
function employees(box) {
  var ec = loaded().filter(function (c) { return has(S.d, c); });
  if (!ec.length) { var nm = loaded().map(function (c) { return DNAME[c]; }).join(', ');
    label('No in/out times for this selection'); box.innerHTML = '<div class="panel msg">The employee list has not been collected for this district on ' + dlabel(S.date) + '.<br>Available: <b>' + (nm || 'none for this date') + '</b></div>'; return; }
  box.innerHTML = '<div class="panel msg">Loading the employee list…</div>';
  return needEmp(ec).then(function () {
    if (view.page !== 'employees') return;
    var P = people(ec), t = total(ec), f = S.g.length || S.st.length, all = offs(selMandals(ec)), n = all.filter(function (o) { return DAY[S.date].T[o]; }).length;
    if (f) { t.emp = P.length; t.on = t.late = t.no = t.lv = 0; P.forEach(function (p) { var r = p.r; if (r[3] > 640) t.late++; else if (r[3] >= 0) t.on++; if (r[3] >= 0 && r[4] < 0) t.no++; if (r[5]) t.lv++; }); finish(t); if (S.g.length) t.reg = null; }
    label(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt(S.date).getDay()] + ' ' + dlabel(S.date) + ' | ' + num(n) + ' of ' + num(all.length) + ' SGSW loaded');
    box.innerHTML = '<div class="cards e">' + card(num(t.sec), 'SGSW count') + card(num(t.emp), 'Total strength') + card(num(t.att), 'Working (attended)', '--on') + card(num(t.on), 'On time (till 10:40)', '--on') + card(num(t.late), 'Late (after 10:40)', '--late') + card(num(t.no), 'No time-out', '--out') + card(num(t.reg), 'Regularised') + card(num(t.lv), 'On leave', '--lv') + card(num(t.abs), 'Absent', '--abs') + '</div>' +
      '<div class="panel"><div class="tools"><div style="flex:1 1 300px"><h2>Employee list</h2><p class="s" style="margin:0">Late and No time-out people are also counted as Attended. The Regularised card is the SGSW district total. Click In time to sort by arrival.</p></div><input id="find" type="search" placeholder="Find an employee" aria-label="Find an employee by name" value="' + esc(view.find) + '"></div><div id="list"></div></div>';
    var draw = function () {
      var q = view.find.trim().toUpperCase(), A = q ? P.filter(function (p) { return p.n.toUpperCase().indexOf(q) >= 0; }) : P.slice(), c = view.sort, s = view.desc ? -1 : 1;
      var key = function (p) { return c === 5 || c === 6 ? (p.r[c - 2] < 0 ? 9999 : p.r[c - 2]) : cell(p, c); };
      A.sort(function (a, b) { var x = key(a), y = key(b); if (x !== y) return (x < y ? -1 : 1) * s; for (var i = 0; i < 5; i++) { x = cell(a, i); y = cell(b, i); if (x !== y) return x < y ? -1 : 1; } return 0; });
      $('#list').innerHTML = '<div class="tbl"><table><thead><tr>' + COLS.map(function (n, i) { return '<th' + (i === c ? ' aria-sort="' + (view.desc ? 'descending' : 'ascending') + '"' : '') + '><button data-sort="' + i + '">' + n + (i === c ? (view.desc ? ' ▼' : ' ▲') : '') + '</button></th>'; }).join('') + '</tr></thead><tbody>' +
        A.slice(0, view.show).map(function (p) { var k = p.r[3] > 640 ? '--late' : p.r[3] >= 0 ? '--on' : p.r[5] ? '--lv' : p.r[6] ? '--out' : '--abs'; return '<tr>' + COLS.map(function (_, i) { return '<td>' + (i === 7 ? '<i style="background:var(' + k + ')"></i>' : '') + esc(cell(p, i)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div><p class="s" style="margin:8px 0 0">Showing ' + num(Math.min(view.show, A.length)) + ' of ' + num(A.length) + ' employees</p>' + (A.length > view.show ? '<button class="more" id="more">Show 500 more</button>' : '');
    };
    draw(); $('#find').oninput = function () { view.find = this.value; view.show = 200; draw(); };
    $('#list').onclick = function (e) { var b = e.target.closest('[data-sort]'); if (b) { var i = +b.dataset.sort; view.desc = view.sort === i && !view.desc; view.sort = i; draw(); } else if (e.target.id === 'more') { view.show += 500; var y = $('.tbl').scrollTop; draw(); $('.tbl').scrollTop = y; } };
  });
}

/* ---------- filters ---------- */
function label(t) { $('#label').textContent = t; }
function opts(k) {
  if (k === 'd') return IX.districts.map(function (d) { return [d[0], d[1]]; });
  if (k === 'm') { var two = selDistricts().length > 1; return IX.mandals.map(function (m, i) { return [i, m[1] + (two ? ' · ' + DNAME[m[0]] : ''), m[0]]; }).filter(function (m) { return has(S.d, m[2]); }).sort(function (a, b) { return a[1] < b[1] ? -1 : 1; }); }
  if (k === 'o') { var ms = {}; selMandals(selDistricts()).forEach(function (m) { ms[m] = 1; }); return IX.offices.filter(function (o) { return ms[o[2]]; }).map(function (o) { return [o[0], o[1]]; }).sort(function (a, b) { return a[1] < b[1] ? -1 : 1; }); }
  if (k === 'g') { var g = {}; loaded().filter(function (c) { return has(S.d, c); }).forEach(function (c) { var e = EMP[S.date + '_' + c]; if (e) e.g.forEach(function (x) { g[x] = 1; }); }); return Object.keys(g).sort().map(function (x) { return [x, x]; }); }
  return STAT.map(function (s, i) { return [i, s]; });
}
var NAMES = { d: 'District', m: 'Mandal', o: 'SGSW', g: 'Designation', st: 'Status' };
function nameOf(k, v) { if (k === 'd') return DNAME[v]; if (k === 'm') return IX.mandals[v][1]; if (k === 'st') return STAT[v]; if (k === 'g') return v; for (var i = 0; i < IX.offices.length; i++) if (IX.offices[i][0] === v) return IX.offices[i][1]; }
function filters() {
  var ks = view.page === 'employees' ? ['d', 'm', 'o', 'g', 'st'] : ['d', 'm', 'o'];
  var any = ks.some(function (k) { return S[k].length; });
  $('#filters').innerHTML = '<label class="f"><span>Date</span><select id="date">' + IX.dates.slice().reverse().map(function (d) { return '<option value="' + d + '"' + (d === S.date ? ' selected' : '') + '>' + dlabel(d) + '</option>'; }).join('') + '</select></label>' +
    ks.map(function (k) { var v = S[k]; return '<div class="f"><span id="l' + k + '">' + NAMES[k] + '</span><button id="b' + k + '" data-open="' + k + '" aria-expanded="false" aria-labelledby="l' + k + ' b' + k + '"' + (v.length ? ' class="on"' : '') + '>' + (v.length === 0 ? 'All' : v.length === 1 ? esc(nameOf(k, v[0])) : v.length + ' selected') + '</button></div>'; }).join('') +
    (any ? '<button id="clear">Clear filters</button>' : '') + (view.page === 'snapshot' ? '<p class="note">1) Total employees = Attended + Absent + Leave<br>2) Attended = On-time + Late</p>' : '');
}
function closeMenu() { var m = $('.menu'); if (m) { var b = m.parentNode.querySelector('button'); m.remove(); b.setAttribute('aria-expanded', 'false'); return b; } }
function openMenu(k) {
  var b = $('#b' + k), all = opts(k), box = document.createElement('div'); closeMenu(); box.className = 'menu'; b.setAttribute('aria-expanded', 'true');
  box.innerHTML = (all.length > 8 ? '<input type="search" placeholder="Search" aria-label="Search ' + NAMES[k] + '">' : '') + '<div></div>'; b.parentNode.appendChild(box);
  var list = function (q) { q = q.toUpperCase(); var a = all.filter(function (o) { return !q || o[1].toUpperCase().indexOf(q) >= 0; }), on = function (o) { return S[k].indexOf(o[0]) >= 0; };
    var show = a.filter(on).concat(a.filter(function (o) { return !on(o); }).slice(0, 200));
    $('div', box).innerHTML = show.map(function (o) { return '<label><input type="checkbox" value="' + esc(o[0]) + '"' + (on(o) ? ' checked' : '') + '>' + esc(o[1]) + '</label>'; }).join('') + (a.length > show.length ? '<small>' + num(a.length - show.length) + ' more. Type to search.</small>' : a.length ? '' : '<small>No match</small>'); };
  list(''); var s = $('input[type=search]', box); if (s) { s.oninput = function () { list(s.value); }; s.focus(); }
  box.onchange = function (e) { if (e.target.type !== 'checkbox') return; var v = e.target.value; if (k === 'd' || k === 'm' || k === 'st') v = +v;
    S[k] = e.target.checked ? S[k].concat([v]) : S[k].filter(function (x) { return x !== v; });
    if (k === 'd') { S.m = S.m.filter(function (m) { return has(S.d, IX.mandals[m][0]); }); S.g = []; }
    if (k === 'd' || k === 'm') { var ok = {}; opts('o').forEach(function (o) { ok[o[0]] = 1; }); S.o = S.o.filter(function (o) { return ok[o]; }); }
    b.textContent = !S[k].length ? 'All' : S[k].length === 1 ? nameOf(k, S[k][0]) : S[k].length + ' selected'; b.className = S[k].length ? 'on' : '';
    reset(); body(); };
}
function reset() { view.slot = 0; view.drill = []; view.ndrill = []; view.show = 200; }

/* ---------- drawing ---------- */
function sync() { var x = DAY[S.date], best = 0, text = ''; selDistricts().forEach(function (c) { var v = x.d[c]; if (!v) return; var m = /(\d+)-(\d+)-(\d+) (\d+):(\d+) (AM|PM)/.exec(v[11]); if (!m) return; var t = Date.UTC(+m[3], m[2] - 1, +m[1], m[4] % 12 + (m[6] === 'PM' ? 12 : 0), +m[5]); if (!text || t > best) { best = t; text = v[11]; } }); return text; }
function body() {
  var box = $('#page'), y = window.scrollY;
  if (view.page !== 'employees') label(dlabel(S.date) + ' | site sync ' + (sync() || '–'));
  var r = view.page === 'snapshot' ? snapshot(box) : view.page === 'timein' ? timein(box) : employees(box);
  window.scrollTo(0, y); if (r && r.catch) r.catch(fail); $('#tip').hidden = true;
}
function draw() {
  var p = location.hash.slice(1); view.page = PAGES[p] ? p : 'snapshot';
  document.querySelectorAll('#nav a').forEach(function (a) { if (a.hash === '#' + view.page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('#sub').textContent = PAGES[view.page]; document.title = 'SGSW Attendance | ' + PAGES[view.page]; filters(); body();
}
function setDate(d) { S.date = d; S.g = []; return need('day_' + d + '.js').then(function () { prepDay(d); draw(); }); }
function fail(e) { label('Data could not be loaded'); $('#page').innerHTML = '<div class="panel msg">The attendance data could not be loaded. Check the connection and reload the page.</div>'; if (window.console) console.error(e); }

document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-open]'); if (b) { if (b.getAttribute('aria-expanded') === 'true') closeMenu(); else openMenu(b.dataset.open); return; }
  if (!e.target.closest('.menu') && $('.menu')) { closeMenu(); filters(); }
  if (e.target.id === 'clear') { S.d = []; S.m = []; S.o = []; S.g = []; S.st = []; reset(); draw(); return; }
  b = e.target.closest('[data-slot],[data-sd],[data-nd],[data-sup],[data-nup]'); if (!b) return; var D = b.dataset;
  if (D.slot) { view.slot = +D.slot; view.drill = []; } else if (D.sd) { view.drill = level(view.drill).p.concat([+D.sd]); } else if (D.nd) { view.ndrill = level(view.ndrill).p.concat([+D.nd]); }
  else if (D.sup) { if (D.sup === '0') view.slot = 0; view.drill = D.sup === '0' ? [] : view.drill.slice(0, 1); } else view.ndrill = view.ndrill.slice(0, +D.nup);
  body();
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if ($('.menu')) { closeMenu(); filters(); } $('#tip').hidden = true; } if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.slot) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
document.addEventListener('change', function (e) { if (e.target.id === 'date') { reset(); setDate(e.target.value).catch(fail); } });
document.addEventListener('mousemove', function (e) { var t = $('#tip'), x = e.target.closest && e.target.closest('[data-tip]'); if (!x) { t.hidden = true; return; } t.textContent = x.dataset.tip; t.hidden = false; var w = t.offsetWidth, h = t.offsetHeight; t.style.left = Math.max(4, Math.min(innerWidth - w - 8, e.clientX + 14)) + 'px'; t.style.top = (e.clientY + 16 + h > innerHeight ? e.clientY - h - 10 : e.clientY + 16) + 'px'; });
window.addEventListener('hashchange', function () { closeMenu(); draw(); window.scrollTo(0, 0); });
var w0 = innerWidth; window.addEventListener('resize', function () { if (innerWidth !== w0) { w0 = innerWidth; if (IX && S.date && DAY[S.date] && view.page === 'timein') body(); } });

load('data/index.js?t=' + Date.now()).then(function () {
  IX.districts.forEach(function (d) { DNAME[d[0]] = d[1]; }); IX.mandals.forEach(function (m, i) { (DM[m[0]] = DM[m[0]] || []).push(i); });
  $('#foot').innerHTML = 'Source: public attendance reports on <a href="https://sgsw.ap.gov.in" rel="noopener">sgsw.ap.gov.in</a>. Data collected ' + esc(IX.built) + '. This is not an official government website; SGSW’s own site is the authority for these figures.';
  // open on the newest day that at least 80% of SGSW have submitted, as the report does
  return Promise.all(IX.dates.map(function (d) { return need('day_' + d + '.js'); })).then(function () {
    var ds = IX.dates.slice().reverse(), pick = ds.filter(function (d) { var a = 0, b = 0, x = DAY[d].d; Object.keys(x).forEach(function (c) { a += x[c][12]; b += x[c][0]; }); return b && a / b >= 0.8; })[0] || ds[0];
    return setDate(pick);
  });
}).catch(fail);
})();
