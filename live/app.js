/* SGSW Attendance Analytics, live version: every figure is fetched from SGSW when it is asked for. */
(function () {
'use strict';
var FIRST = '2026-01-01';
var D = [], DNAME = {}, DAYROWS = {};
var S = { date: null, d: null, m: null, o: null, g: [], st: [] };
var view = { page: 'snapshot', slot: 0, drill: [], ndrill: [], sort: 2, desc: false, show: 200, find: '' };
var PAGES = { snapshot: 'Daily snapshot', timein: 'Time-in slots, designation', employees: 'Employee attendance' };
var SLOTS = ['Till 10:40 AM', '10:41 - 11:30 AM', 'After 11:30 AM'];
var STAT = ['Attended', 'Late (after 10:40)', 'No time-out', 'On leave', 'Regularised', 'Not attended'];
var SER = [['on', 'On Time or Grace', '--on'], ['late', 'Late (after 10:40)', '--late'], ['lv', 'Leaves', '--lv'], ['abs', 'Absent', '--abs']];
var NAMES = { d: 'District', m: 'Mandal', o: 'SGSW', g: 'Designation', st: 'Status' };
var $ = function (q, r) { return (r || document).querySelector(q); };
var esc = function (t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
var num = function (v) { return v == null ? '–' : v.toLocaleString('en-US'); };
var div = function (a, b) { return b ? a / b : null; };
var pct = function (v) { return v == null ? '–' : (v * 100).toFixed(1); };
var K = function (v) { return v >= 1e4 ? Math.round(v / 1e3) + 'K' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : String(v); };
var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var dt = function (d) { var p = d.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); };
var dlabel = function (d) { var x = dt(d); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getDay()] + ' ' + x.getDate() + ' ' + MON[x.getMonth()] + ' ' + x.getFullYear(); };
var iso = function (ms) { return new Date(ms).toISOString().slice(0, 10); };
var today = function () { return iso(Date.now() + 330 * 60000); };
var minute = function (t) { var m = /(\d+):(\d+)(?::\d+)?\s*(AM|PM)?/i.exec(t || ''); if (!m) return -1; var h = +m[1]; if (m[3]) h = h % 12 + (m[3].toUpperCase() === 'PM' ? 12 : 0); return h * 60 + +m[2]; };
var hhmm = function (t) { if (t < 0) return 'NA'; var h = Math.floor(t / 60), m = t % 60; return ('0' + (h % 12 || 12)).slice(-2) + ':' + ('0' + m).slice(-2) + (h < 12 ? ' AM' : ' PM'); };

/* ---------- live data ---------- */
var kept = {};
function get(name, q) {
  var u = 'api/' + name + '?' + new URLSearchParams(q || {}), age = S.date === today() ? 3e5 : 18e5, c = kept[u];
  if (c && Date.now() - c.t < age) return c.p;
  var p = fetch(u).then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.rows) throw new Error(j.error || 'No answer'); return j.rows; }); });
  kept[u] = { t: Date.now(), p: p }; p.catch(function () { delete kept[u]; }); return p;
}
function day(d) { return get('day', { date: d }).then(function (rows) { var x = {}; rows.forEach(function (r) { x[r[0]] = r.slice(1); if (!DNAME[r[0]]) DNAME[r[0]] = r[14]; }); DAYROWS[d] = x; return x; }); }
function mandals(d) { return get('mandals', { d: d }); }
function flag(name) { return /\(U\)/.test(name) ? 'U' : 'R'; }
function offices(d, m) { var date = S.date; return mandals(d).then(function (ms) { var x = ms.filter(function (r) { return r[0] === m; })[0]; return get('offices', { date: date, d: d, m: m, f: flag(x ? x[1] : '') }); }); }
function finish(r) { r.att = r.on + r.late; r.abs = Math.max(0, r.emp - r.att - r.lv); return r; }
function sumDay(codes) {
  var x = DAYROWS[S.date], r = { sec: 0, ns: 0, emp: 0, on: 0, late: 0, lv: 0, reg: 0, slot: [0, 0, 0] }, out = 0;
  codes.forEach(function (c) { var v = x[c]; if (!v) return; r.sec += v[0]; r.ns += v[1]; r.emp += v[2]; r.on += v[3] + v[4]; r.late += v[5] + v[6] + v[7]; out += v[8]; r.lv += v[9]; r.reg += v[10]; r.slot[0] += v[3] + v[4]; r.slot[1] += v[5]; r.slot[2] += v[6] + v[7]; });
  r.no = Math.max(0, r.on + r.late - out); return finish(r);
}
// offices and mandals come in the same columns
function sumRows(rows) {
  var r = { sec: 0, ns: 0, emp: 0, on: 0, late: 0, lv: 0, reg: null }, out = 0;
  rows.forEach(function (v) { r.sec += v[2]; r.ns += v[3]; r.emp += v[4]; r.on += v[5]; r.late += v[6]; out += v[7]; r.lv += v[8]; });
  r.no = Math.max(0, r.on + r.late - out); r.slot = [r.on, r.late, 0]; return finish(r);
}
// exact figures from the employees' own times, once an office has loaded; otherwise SGSW's office totals
function byTimes(rows) {
  var x = staff[[S.date, S.d, S.m].join()], r = sumRows(rows); r.rough = true;
  if (!x || !x.all || !rows.every(function (o) { return x.rows[o[0]] || !o[4]; })) return r;
  var t = { emp: 0, on: 0, late: 0, lv: 0, no: 0, slot: [0, 0, 0] }; rows.forEach(function (o) { (x.rows[o[0]] || []).forEach(function (e) { var i = minute(e[2]); t.emp++; if (i >= 0) { t[i > 640 ? 'late' : 'on']++; t.slot[i <= 640 ? 0 : i <= 690 ? 1 : 2]++; if (minute(e[3]) < 0) t.no++; } else if (e[4]) t.lv++; }); });
  Object.keys(t).forEach(function (k) { r[k] = t[k]; }); r.rough = false; return finish(r);
}
var ROUGH = '<p class="s">About mandals and SGSW: the office totals SGSW publishes use an earlier cut-off (about 10:30, not 10:40) and miss some attendance, so they are lower than the district figures. Choose a mandal and open Employee Attendance to get exact 10:40 figures for it.</p>';
// what lies inside a place: districts, then mandals, then SGSW
function inside(p) {
  var one = function (rows) { return rows.map(function (v) { var r = S.m && p.length === 2 && p[1] === S.m ? byTimes([v]) : sumRows([v]); if (r.rough == null) r.rough = true; r.k = v[0]; r.n = v[1]; return r; }); };
  if (!p.length) return Promise.resolve(Object.keys(DAYROWS[S.date]).map(function (c) { var r = sumDay([c]); r.k = +c; r.n = DNAME[c]; return r; }));
  if (p.length === 1) return Promise.all([get('dmandals', { date: S.date, d: p[0] }), mandals(p[0])]).then(function (a) { var nm = {}; a[1].forEach(function (m) { nm[m[0]] = m[1]; }); return one(a[0].map(function (v) { v = v.slice(); v[1] = nm[v[0]] || v[1]; return v; })); });
  return offices(p[0], p[1]).then(function (rows) { return one(S.o ? rows.filter(function (r) { return r[0] === S.o; }) : rows).map(function (r) { r.k = null; return r; }); });
}
function place() { return S.m ? [S.d, S.m] : S.d ? [S.d] : []; }
function total() {
  if (S.m) return offices(S.d, S.m).then(function (rows) { return byTimes(S.o ? rows.filter(function (r) { return r[0] === S.o; }) : rows); });
  return Promise.resolve(sumDay(S.d ? [S.d] : Object.keys(DAYROWS[S.date])));
}

/* employees: SGSW gives one office at a time and often refuses, so load ten at once and retry what was refused */
var staff = {}, running = null;
function loadStaff(tick) {
  var date = S.date, d = S.d, m = S.m, key = [date, d, m].join(), x = staff[key] = staff[key] || { key: key, rows: {}, reg: null, list: [] };
  if (running && running !== x) running.stop = true;
  x.stop = false; running = x; x.tick = tick;
  return offices(d, m).then(function (all) {
    x.all = all;
    var todo = (S.o ? all.filter(function (o) { return o[0] === S.o; }) : all).filter(function (o) { return !x.rows[o[0]] && o[4] > 0; });
    if (!x.regp) x.regp = get('regularised', { date: date, d: d, m: m }).then(function (a) { x.reg = {}; a.forEach(function (r) { x.reg[r[0] + '|' + r[1]] = 1; }); x.tick(); }, function () { x.regp = null; });
    x.want = (S.o ? 1 : all.filter(function (o) { return o[4] > 0; }).length); x.busy = todo.length > 0; x.tick();
    var round = function (list, left) {
      var q = list.slice(), failed = [], one = function () { if (!q.length || x.stop) return; var o = q.shift();
        return get('employees', { date: date, d: d, m: m, o: o[0] }).then(function (r) { x.rows[o[0]] = r; x.tick(); }, function () { failed.push(o); }).then(one); };
      return Promise.all([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(one)).then(function () { if (failed.length && left && !x.stop) return round(failed, left - 1); });
    };
    return round(todo, 3).then(function () { if (!x.stop) { x.busy = false; x.tick(); } });
  });
}
function people(x) {
  var a = []; x.all.forEach(function (o) { if (S.o && o[0] !== S.o) return; (x.rows[o[0]] || []).forEach(function (e) { var i = minute(e[2]), t = minute(e[3]), lv = i < 0 && e[4] ? 1 : 0;
    var p = { n: e[0], g: e[1], i: i, t: t, lv: lv, off: o[1] }; p.rg = i < 0 && !lv && x.reg && x.reg[o[0] + '|' + e[0].toUpperCase()] ? 1 : 0;
    p.st = i >= 0 ? (i > 640 ? 'Late (after 10:40)' : 'Attended') + (t < 0 ? ', no time-out' : '') : lv ? 'On leave' : p.rg ? 'Regularised' : 'Not attended'; a.push(p); }); });
  return a;
}
function inStatus(p, s) { return s === 0 ? p.i >= 0 : s === 1 ? p.i > 640 : s === 2 ? p.i >= 0 && p.t < 0 : s === 3 ? !!p.lv : s === 4 ? !!p.rg : p.i < 0 && !p.lv && !p.rg; }
function got(x) { return x.all.filter(function (o) { return (!S.o || o[0] === S.o) && x.rows[o[0]]; }).length; }

/* ---------- pieces ---------- */
function card(v, name, col) { return '<div class="card"' + (col ? ' style="--c:var(' + col + ')"' : '') + '><b>' + v + '</b><span>' + name + '</span></div>'; }
function tip(t) { return ' data-tip="' + esc(t) + '"'; }
var LEG = '<div class="legend">' + SER.map(function (s) { return '<span><i style="background:var(' + s[2] + ')"></i>' + s[1] + '</span>'; }).join('') + '</div>';
var NONE = '<p class="msg">Nothing to show for this selection.</p>';
function wait(t) { return '<div class="load">' + t + '</div>'; }
function sorry(what) { return '<p class="msg">SGSW’s site did not give ' + what + '.<br><button class="retry" data-retry="1">Try again</button></p>'; }
function bars(rows, col, fmt, click) {
  var max = Math.max.apply(null, rows.map(function (r) { return r.v; }).concat(1e-9));
  return rows.map(function (r) { var t = click && r.k != null ? 'button' : 'div';
    return '<' + t + ' class="bar"' + (t === 'button' ? ' data-' + click + '="' + r.k + '"' : '') + tip(r.t) + '><span>' + esc(r.n) + '</span><div class="one"><i style="width:' + (78 * r.v / max) + '%;background:var(' + col + ')"></i><em>' + fmt(r.v) + '</em></div></' + t + '>'; }).join('') || NONE;
}
function fill(id, turnNo, p, what) { return p.then(function (h) { var e = $(id); if (e && turnNo === turn) e.innerHTML = h; }, function (err) { var e = $(id); if (e && turnNo === turn) e.innerHTML = sorry(what); if (window.console) console.warn(err); }); }

/* ---------- page 1 ---------- */
function snapshot(box, my) {
  var inner = S.o || S.m ? 'SGSW' : S.d ? 'Mandal' : 'District';
  box.innerHTML = '<div id="cards">' + wait('Getting the figures from SGSW…') + '</div><div class="row r1"><div class="panel"><h2>Attendance status</h2><p class="s">Employees in the current selection</p><div id="donut"></div></div><div class="panel"><h2>' + inner + ' comparison</h2><p class="s">Highest attended % first</p>' + LEG + '<div class="scroll" id="cmp">' + wait('Loading…') + '</div></div></div>';
  fill('#cards', my, total().then(function (t) { if (my === turn) $('#donut').innerHTML = donut(t);
    return '<div class="cards">' + card(num(t.sec), 'SGSW count') + card(num(t.emp), 'Total Employees') + card(num(t.att), 'Attended', '--on') + card(num(t.on), t.rough ? 'On time (till about 10:30)' : 'On time (till 10:40)', '--on') + card(num(t.late), t.rough ? 'Late (after about 10:30)' : 'Late (after 10:40)', '--late') + card(num(t.lv), 'Leaves', '--lv') + card(num(t.abs), 'Absent', '--abs') + card(num(t.no), 'No Time-out', '--out') + card(num(t.reg), 'Regularised') + card(num(t.ns), 'SGSW Not Submitted') + '</div><div class="cards p">' + card(pct(div(t.att, t.emp)), 'Attended %', '--on') + card(pct(div(t.late, t.att)), 'Late % of Attended', '--late') + card(pct(div(t.abs, t.emp)), 'Absent %', '--abs') + card(pct(div(t.no, t.att)), 'No Time-out %', '--out') + card(pct(div(t.ns, t.sec)), 'SGSW Not Submitted %') + '</div>' + (t.rough ? ROUGH : ''); }), 'these figures');
  fill('#cmp', my, inside(place()).then(function (rows) {
    return (S.d && !S.m ? ROUGH : '') + (rows.filter(function (r) { return r.emp; }).sort(function (a, b) { return b.att / b.emp - a.att / a.emp; }).map(function (r) { var tot = r.on + r.late + r.lv + r.abs, go = r.k != null;
      return '<' + (go ? 'button data-go="' + r.k + '"' : 'div') + ' class="bar"' + tip(r.n + '\nAttended ' + pct(r.att / r.emp) + '%\n' + SER.map(function (s) { return s[1] + ': ' + num(r[s[0]]); }).join('\n') + (go ? '\nClick to open' : '')) + '><span>' + esc(r.n) + '</span><div class="stack">' + SER.map(function (s) { var f = r[s[0]] / tot; return '<i style="width:' + 100 * f + '%;background:var(' + s[2] + ')">' + (f > 0.085 ? num(r[s[0]]) : '') + '</i>'; }).join('') + '</div></' + (go ? 'button' : 'div') + '>'; }).join('') || NONE); }), 'this comparison');
}
function donut(t) {
  var sum = SER.reduce(function (a, s) { return a + t[s[0]]; }, 0), R = 70, C = 2 * Math.PI * R, at = 0, arcs = '';
  SER.forEach(function (s) { var f = div(t[s[0]], sum) || 0, len = f * C; if (len > 0) arcs += '<circle r="' + R + '" cx="100" cy="100" fill="none" stroke="var(' + s[2] + ')" stroke-width="34" stroke-dasharray="' + Math.max(0.5, len - 2) + ' ' + C + '" stroke-dashoffset="' + (-at) + '" transform="rotate(-90 100 100)"' + tip(s[1] + '\n' + num(t[s[0]]) + ' (' + pct(f) + '%)') + '/>'; at += len; });
  return '<div class="donut"><svg viewBox="0 0 200 200" role="img" aria-label="Attendance status; the same figures are listed below">' + arcs + '<text x="100" y="98" text-anchor="middle" font-size="25" font-weight="600">' + num(t.emp) + '</text><text x="100" y="117" text-anchor="middle" font-size="12">employees</text></svg><ul>' + SER.map(function (s) { return '<li><i style="background:var(' + s[2] + ')"></i>' + s[1] + '<b>' + num(t[s[0]]) + '</b><em>' + pct(div(t[s[0]], sum)) + '%</em></li>'; }).join('') + '</ul></div>';
}

/* ---------- page 2 ---------- */
function crumbs(p, key, first) {
  var fixed = place().length, b = [key === 's' || !fixed ? '<button data-' + key + 'up="0">' + first + '</button>' : ''];
  if (p[0]) b.push(p[1] && fixed < 2 ? '<button data-' + key + 'up="1">' + esc(DNAME[p[0]]) + '</button>' : '<span>' + esc(DNAME[p[0]]) + '</span>');
  if (p[1]) b.push('<span>' + esc(MN[p[1]] || '') + '</span>');
  return '<div class="crumb">' + b.filter(Boolean).join('<span>›</span>') + '</div>';
}
var MN = {};
function path(extra) { var p = place(); return extra.length > p.length ? extra : p; }
function area(v, w) {
  var H = 270, top = 34, base = 232, pad = Math.min(90, w * 0.17), max = Math.max.apply(null, v.concat(1)), X = [pad, w / 2, w - pad], col = ['--on', '--late', '--abs'];
  var Y = v.map(function (n) { return base - (base - top) * n / max; }), pts = X.map(function (x, i) { return x + ',' + Y[i]; }).join(' ');
  return '<svg width="' + w + '" height="' + H + '" role="img" aria-label="' + SLOTS.map(function (s, i) { return s + ': ' + num(v[i]); }).join('; ') + '"><defs><linearGradient id="ga" gradientUnits="userSpaceOnUse" x1="' + X[0] + '" x2="' + X[2] + '">' + col.map(function (c, i) { return '<stop offset="' + i / 2 + '" stop-color="var(' + c + ')"/>'; }).join('') + '</linearGradient></defs><line x1="0" x2="' + w + '" y1="' + base + '" y2="' + base + '" stroke="#C8C6C4"/><polygon points="' + X[0] + ',' + base + ' ' + pts + ' ' + X[2] + ',' + base + '" fill="url(#ga)" opacity=".3"/><polyline points="' + pts + '" fill="none" stroke="url(#ga)" stroke-width="2.5"/>' +
    X.map(function (x, i) { return '<circle cx="' + x + '" cy="' + Y[i] + '" r="6" fill="var(' + col[i] + ')" stroke="#fff" stroke-width="2"/><text x="' + (x + (i === 1 ? 20 : 0)) + '" y="' + (Y[i] - 13) + '" text-anchor="middle" font-size="15" font-weight="600">' + K(v[i]) + '</text><text x="' + x + '" y="' + (base + 22) + '" text-anchor="middle" font-size="12">' + SLOTS[i] + '</text><rect class="hit" tabindex="0" role="button" aria-label="Show ' + SLOTS[i] + ' by place" data-slot="' + (i + 1) + '" x="' + (x - w / 6) + '" y="0" width="' + w / 3 + '" height="' + H + '" fill="transparent"' + tip(SLOTS[i] + '\n' + num(v[i]) + ' employees\nClick for the breakdown') + '/>'; }).join('') + '</svg>';
}
function timein(box, my) {
  box.innerHTML = '<div class="row r2"><div class="panel"><h2>When employees marked time-in</h2><div id="in">' + wait('Loading…') + '</div></div><div class="panel"><h2>Time-in but no time-out</h2><p class="s">Employees with no out-time. Click a bar to go inside it</p><div id="no">' + wait('Loading…') + '</div></div></div>' +
    '<div class="row r2"><div class="panel"><h2>Attended % by designation</h2><p class="s dn"></p><div class="scroll" id="g1"></div></div><div class="panel"><h2 id="g2h">Absent % by designation</h2><p class="s dn"></p><div class="scroll" id="g2"></div></div></div>';
  slots(my); noout(my); designations(my);
}
function slots(my) {
  var p = path(view.drill), split = '<p class="s">For mandals and SGSW, SGSW gives only “on time till about 10:30” and “later”, so these are shown under the first two slots. Open Employee Attendance for a mandal to get exact slots for it.</p>';
  $('#in').innerHTML = wait('Loading…');
  return fill('#in', my, view.slot ? inside(p).then(function (rows) { return '<p class="s">' + SLOTS[view.slot - 1] + '</p>' + crumbs(p, 's', 'All time slots') + '<div class="scroll">' + bars(rows.map(function (r) { var v = r.slot[view.slot - 1]; return { k: r.k, n: r.n, v: v, t: r.n + '\n' + SLOTS[view.slot - 1] + ': ' + num(v) }; }).filter(function (r) { return r.v; }).sort(function (a, b) { return b.v - a.v; }), ['--on', '--late', '--abs'][view.slot - 1], num, 'sd') + '</div>' + (rows.some(function (r) { return r.rough; }) ? split : ''); })
    : total().then(function (t) { return '<p class="s">Click a time slot to see where</p>' + area(t.slot, $('#in').clientWidth) + (t.rough ? split : ''); }), 'these figures');
}
function noout(my) {
  var p = path(view.ndrill); $('#no').innerHTML = wait('Loading…');
  return fill('#no', my, inside(p).then(function (rows) { return crumbs(p, 'n', 'All districts') + '<div class="scroll">' + bars(rows.filter(function (r) { return r.no; }).sort(function (a, b) { return b.no - a.no; }).map(function (r) { return { k: r.k, n: r.n, v: r.no, t: r.n + '\nNo time-out: ' + num(r.no) + '\nNo time-out %: ' + pct(div(r.no, r.att)) }; }), '--out', num, 'nd') + '</div>'; }), 'these figures');
}
function designations(my) {
  var note = function (t) { document.querySelectorAll('.dn').forEach(function (e) { e.textContent = t; }); };
  var show = function (G, lab) { var mk = function (f, l) { return G.map(function (g) { var c = f(g); return { n: g.n, v: div(c, g.e) || 0, t: g.n + '\n' + l + ': ' + num(c) + ' of ' + num(g.e) }; }).filter(function (r) { return r.v; }).sort(function (a, b) { return b.v - a.v; }); }, f = function (v) { return pct(v) + '%'; };
    $('#g2h').textContent = lab + ' % by designation'; $('#g1').innerHTML = bars(mk(function (g) { return g.a; }, 'Attended'), '--on', f); $('#g2').innerHTML = bars(mk(function (g) { return g.e - g.a - g.l; }, lab), '--abs', f); };
  if (!S.m) {
    $('#g1').innerHTML = $('#g2').innerHTML = wait('This one takes SGSW about 20 seconds…'); note('');
    return get('designations', { date: S.date }).then(function (rows) { if (my !== turn) return; note('Whole state' + (S.d ? '. SGSW does not give this for one district; choose a mandal for its own figures' : '')); show(rows.map(function (r) { return { n: r[0], e: r[1], a: r[2], l: 0 }; }), 'Absent or on leave'); }, function () { if (my === turn) $('#g1').innerHTML = $('#g2').innerHTML = sorry('the designation figures'); });
  }
  $('#g1').innerHTML = $('#g2').innerHTML = wait('Loading employees…');
  var key = [S.date, S.d, S.m].join();
  return loadStaff(function () { if (my !== turn || !staff[key].all) return; var x = staff[key], G = {}, n = got(x);
    people(x).forEach(function (p) { var g = G[p.g] = G[p.g] || { n: p.g, e: 0, a: 0, l: 0 }; g.e++; if (p.i >= 0) g.a++; if (p.lv) g.l++; });
    note((S.o ? officeName() : MN[S.m]) + ': ' + n + ' of ' + x.want + ' SGSW loaded' + (x.busy ? '…' : n < x.want ? '. SGSW refused the rest' : '')); if (n) show(Object.keys(G).map(function (k) { return G[k]; }), 'Absent'); else if (!x.busy) $('#g1').innerHTML = $('#g2').innerHTML = sorry('the employee list');
  }).catch(function () { if (my === turn) $('#g1').innerHTML = $('#g2').innerHTML = sorry('the employee list'); });
}

/* ---------- page 3 ---------- */
var COLS = ['District', 'Mandal', 'SGSW', 'Designation', 'Employee name', 'In time', 'Out time', 'Status'];
function cell(p, i) { return i === 0 ? DNAME[S.d] : i === 1 ? MN[S.m] : i === 2 ? p.off : i === 3 ? p.g : i === 4 ? p.n : i === 5 ? hhmm(p.i) : i === 6 ? hhmm(p.t) : p.st; }
function employees(box, my) {
  label(dlabel(S.date));
  if (!S.m) { box.innerHTML = '<div class="panel msg"><b>' + (S.d ? 'Choose a mandal' : 'Choose a district and a mandal') + ' above to see its employees.</b><br>SGSW gives in and out times one office at a time, so a mandal can take a minute or two the first time. Pick one SGSW to get it in seconds.</div>'; return; }
  box.innerHTML = '<div id="cards">' + wait('Getting the employees from SGSW…') + '</div><div class="panel"><div class="tools"><div style="flex:1 1 300px"><h2>Employee list</h2><p class="s" style="margin:0" id="prog"></p></div><input id="find" type="search" placeholder="Find an employee" aria-label="Find an employee by name" value="' + esc(view.find) + '"></div><div id="list"></div></div>';
  var key = [S.date, S.d, S.m].join(), last = 0, timer = 0;
  var draw = function () {
    if (my !== turn) return; var x = staff[key]; if (!x || !x.all) return;
    var all = people(x), n = got(x), filt = S.g.length || S.st.length, P = all.filter(function (p) { return (!S.g.length || S.g.indexOf(p.g) >= 0) && (!S.st.length || S.st.some(function (s) { return inStatus(p, s); })); });
    var offs = S.o ? x.all.filter(function (o) { return o[0] === S.o; }) : x.all, t = sumRows(offs);
    if (filt || n >= x.want) { t.emp = P.length; t.on = t.late = t.no = t.lv = 0; P.forEach(function (p) { if (p.i > 640) t.late++; else if (p.i >= 0) t.on++; if (p.i >= 0 && p.t < 0) t.no++; if (p.lv) t.lv++; }); finish(t); } var exact = filt || n >= x.want;
    t.reg = x.reg ? P.filter(function (p) { return p.rg; }).length : null;
    label(dlabel(S.date) + ' | ' + n + ' of ' + x.want + ' SGSW loaded');
    $('#cards').innerHTML = '<div class="cards e">' + card(num(t.sec), 'SGSW count') + card(num(t.emp), 'Total strength') + card(num(t.att), 'Working (attended)', '--on') + card(num(t.on), exact ? 'On time (till 10:40)' : 'On time (till about 10:30)', '--on') + card(num(t.late), exact ? 'Late (after 10:40)' : 'Late (after about 10:30)', '--late') + card(num(t.no), 'No time-out', '--out') + card(num(t.reg), 'Regularised') + card(num(t.lv), 'On leave', '--lv') + card(num(t.abs), 'Absent', '--abs') + '</div>';
    $('#prog').innerHTML = x.busy ? '<span class="load">' + n + ' of ' + x.want + ' SGSW loaded; the list grows as they arrive</span>' : (n < x.want ? 'SGSW refused ' + (x.want - n) + ' of ' + x.want + ' offices. <button class="retry" data-retry="1" style="margin:0 0 4px">Fetch them again</button><br>' : '') + 'Late and No time-out people are also counted as Attended. Click In time to sort by arrival.' + (x.reg ? '' : ' SGSW did not give the regularised list, so those people show as Not attended.');
    list(P);
  };
  var list = function (P) {
    var q = view.find.trim().toUpperCase(), A = q ? P.filter(function (p) { return p.n.toUpperCase().indexOf(q) >= 0; }) : P.slice(), c = view.sort, s = view.desc ? -1 : 1;
    var k = function (p) { return c === 5 || c === 6 ? ((c === 5 ? p.i : p.t) < 0 ? 9999 : c === 5 ? p.i : p.t) : cell(p, c); };
    A.sort(function (a, b) { var x = k(a), y = k(b); if (x !== y) return (x < y ? -1 : 1) * s; for (var i = 2; i < 5; i++) { x = cell(a, i); y = cell(b, i); if (x !== y) return x < y ? -1 : 1; } return 0; });
    $('#list').innerHTML = '<div class="tbl"><table><thead><tr>' + COLS.map(function (n, i) { return '<th' + (i === c ? ' aria-sort="' + (view.desc ? 'descending' : 'ascending') + '"' : '') + '><button data-sort="' + i + '">' + n + (i === c ? (view.desc ? ' ▼' : ' ▲') : '') + '</button></th>'; }).join('') + '</tr></thead><tbody>' + A.slice(0, view.show).map(function (p) { var k = p.i > 640 ? '--late' : p.i >= 0 ? '--on' : p.lv ? '--lv' : p.rg ? '--out' : '--abs'; return '<tr>' + COLS.map(function (_, i) { return '<td>' + (i === 7 ? '<i style="background:var(' + k + ')"></i>' : '') + esc(cell(p, i)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div><p class="s" style="margin:8px 0 0">Showing ' + num(Math.min(view.show, A.length)) + ' of ' + num(A.length) + ' employees</p>' + (A.length > view.show ? '<button class="more" id="more">Show 500 more</button>' : '');
  };
  redraw = draw;
  $('#find').oninput = function () { view.find = this.value; view.show = 200; draw(); };
  $('#list').onclick = function (e) { var b = e.target.closest('[data-sort]'); if (b) { var i = +b.dataset.sort; view.desc = view.sort === i && !view.desc; view.sort = i; draw(); } else if (e.target.id === 'more') { view.show += 500; draw(); } };
  loadStaff(function () { clearTimeout(timer); var w = Date.now() - last; if (w > 700) { last = Date.now(); draw(); } else timer = setTimeout(function () { last = Date.now(); draw(); }, 700 - w); }).then(draw, function (e) { if (my === turn) $('#cards').innerHTML = sorry('this mandal’s offices'); });
}
var redraw = null;

/* ---------- filters ---------- */
function label(t) { $('#label').textContent = t; }
var ONAME = {};
function officeName() { return ONAME[S.o] || 'SGSW'; }
function opts(k) {
  if (k === 'd') return Promise.resolve(D);
  if (k === 'm') return mandals(S.d).then(function (a) { a.forEach(function (m) { MN[m[0]] = m[1]; }); return a; });
  if (k === 'o') return offices(S.d, S.m).then(function (a) { return a.map(function (o) { ONAME[o[0]] = o[1]; return [o[0], o[1]]; }).sort(function (a, b) { return a[1] < b[1] ? -1 : 1; }); });
  if (k === 'g') { var x = staff[[S.date, S.d, S.m].join()], g = {}; if (x && x.all) people(x).forEach(function (p) { g[p.g] = 1; }); return Promise.resolve(Object.keys(g).sort().map(function (v) { return [v, v]; })); }
  return Promise.resolve(STAT.map(function (s, i) { return [i, s]; }));
}
function text(k) { var v = S[k]; if (k === 'd') return v ? DNAME[v] : 'All'; if (k === 'm') return v ? MN[v] : S.d ? 'All' : 'Choose a district first'; if (k === 'o') return v ? officeName() : S.m ? 'All' : 'Choose a mandal first'; return !v.length ? 'All' : v.length > 1 ? v.length + ' selected' : k === 'st' ? STAT[v[0]] : v[0]; }
function filters() {
  var ks = view.page === 'employees' ? ['d', 'm', 'o', 'g', 'st'] : ['d', 'm', 'o'];
  $('#filters').innerHTML = '<label class="f"><span>Date</span><input type="date" id="date" min="' + FIRST + '" max="' + today() + '" value="' + S.date + '"></label>' + ks.map(function (k) { var off = k === 'm' ? !S.d : k === 'd' || k === 'st' ? false : !S.m, v = S[k];
    return '<div class="f"><span id="l' + k + '">' + NAMES[k] + '</span><button id="b' + k + '" data-open="' + k + '" aria-expanded="false" aria-labelledby="l' + k + ' b' + k + '"' + (off ? ' disabled' : '') + ((Array.isArray(v) ? v.length : v) ? ' class="on"' : '') + '>' + esc(off && k === 'g' ? 'All' : text(k)) + '</button></div>'; }).join('') +
    (S.d || S.g.length || S.st.length ? '<button id="clear">Clear filters</button>' : '') + (view.page === 'snapshot' ? '<p class="note">1) Total employees = Attended + Absent + Leave<br>2) Attended = On-time + Late</p>' : '');
}
function closeMenu() { var m = $('.menu'); if (m) { var b = m.parentNode.querySelector('button'); m.remove(); b.setAttribute('aria-expanded', 'false'); } }
function openMenu(k) {
  closeMenu(); var b = $('#b' + k), many = k === 'g' || k === 'st', box = document.createElement('div'); box.className = 'menu'; b.setAttribute('aria-expanded', 'true'); box.innerHTML = wait('Loading…'); b.parentNode.appendChild(box);
  opts(k).then(function (all) {
    if (!box.isConnected) return; if (!many) all = [['', 'All']].concat(all);
    box.innerHTML = (all.length > 8 ? '<input type="search" placeholder="Search" aria-label="Search ' + NAMES[k] + '">' : '') + '<div></div>';
    var list = function (q) { q = q.toUpperCase(); var a = all.filter(function (o) { return !q || o[1].toUpperCase().indexOf(q) >= 0; });
      $('div', box).innerHTML = a.map(function (o) { var on = many ? S[k].indexOf(o[0]) >= 0 : (S[k] || '') === o[0]; return '<label><input type="' + (many ? 'checkbox' : 'radio') + '" name="pick" value="' + esc(o[0]) + '"' + (on ? ' checked' : '') + '>' + esc(o[1]) + '</label>'; }).join('') || '<small>' + (k === 'g' && !q ? 'Available once employees have loaded' : 'No match') + '</small>'; };
    list(''); var s = $('input[type=search]', box); if (s) { s.oninput = function () { list(s.value); }; s.focus(); }
    box.onchange = function (e) { var t = e.target; if (t.type === 'radio') { closeMenu(); choose(k, t.value === '' ? null : +t.value); } else if (t.type === 'checkbox') { var v = k === 'st' ? +t.value : t.value; S[k] = t.checked ? S[k].concat([v]) : S[k].filter(function (x) { return x !== v; }); b.textContent = text(k); b.className = S[k].length ? 'on' : ''; view.show = 200; if (redraw) redraw(); } };
  }, function () { if (box.isConnected) box.innerHTML = '<small>SGSW did not answer. Close this list and open it again.</small>'; });
}
function choose(k, v) { S[k] = v; if (k === 'd') { S.m = null; } if (k !== 'o') S.o = null; S.g = []; reset(); draw(); }
function reset() { view.slot = 0; view.drill = []; view.ndrill = []; view.show = 200; }

/* ---------- drawing ---------- */
function sync() { var x = DAYROWS[S.date], best = 0, out = ''; (S.d ? [S.d] : Object.keys(x)).forEach(function (c) { var v = x[c], m = v && /(\d+)-(\d+)-(\d+) (\d+):(\d+) (AM|PM)/.exec(v[11]); if (!m) return; var t = Date.UTC(+m[3], m[2] - 1, +m[1], m[4] % 12 + (m[6] === 'PM' ? 12 : 0), +m[5]); if (!out || t > best) { best = t; out = v[11]; } }); return out; }
var turn = 0;
function body() {
  var my = ++turn, box = $('#page'); redraw = null; $('#tip').hidden = true;
  if (!DAYROWS[S.date]) { label(dlabel(S.date)); box.innerHTML = '<div class="panel">' + wait('Getting ' + dlabel(S.date) + ' from SGSW…') + '</div>';
    return day(S.date).then(function () { if (my === turn) body(); }, function () { if (my === turn) box.innerHTML = '<div class="panel">' + sorry('any figures for ' + dlabel(S.date) + '. It may be a date without data, or their site may be busy') + '</div>'; }); }
  label(dlabel(S.date) + ' | site sync ' + (sync() || '–'));
  (view.page === 'snapshot' ? snapshot : view.page === 'timein' ? timein : employees)(box, my);
}
function draw() {
  var p = location.hash.slice(1); view.page = PAGES[p] ? p : 'snapshot';
  document.querySelectorAll('#nav a').forEach(function (a) { if (a.hash === '#' + view.page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('#sub').textContent = PAGES[view.page]; document.title = 'SGSW Attendance | ' + PAGES[view.page]; filters(); body();
}
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-open]'); if (b) { if (b.getAttribute('aria-expanded') === 'true') closeMenu(); else openMenu(b.dataset.open); return; }
  if (!e.target.closest('.menu') && $('.menu')) { closeMenu(); filters(); }
  if (e.target.id === 'clear') { S.d = S.m = S.o = null; S.g = []; S.st = []; reset(); draw(); return; }
  if (e.target.closest('[data-retry]')) { body(); return; }
  b = e.target.closest('[data-go]'); if (b) { var v = +b.dataset.go; mandals(S.d || v).then(function (a) { a.forEach(function (m) { MN[m[0]] = m[1]; }); choose(S.d ? 'm' : 'd', v); }); return; }
  b = e.target.closest('[data-slot],[data-sd],[data-nd],[data-sup],[data-nup]'); if (!b) return; var q = b.dataset;
  var deeper = function (cur, v) { var p = path(cur).concat([+v]); return mandals(p[0]).then(function (a) { a.forEach(function (m) { MN[m[0]] = m[1]; }); return p; }); };
  if (q.slot) { view.slot = +q.slot; view.drill = []; slots(turn); } else if (q.sd) deeper(view.drill, q.sd).then(function (p) { view.drill = p; slots(turn); }); else if (q.nd) deeper(view.ndrill, q.nd).then(function (p) { view.ndrill = p; noout(turn); });
  else if (q.sup) { if (q.sup === '0') view.slot = 0; view.drill = view.drill.slice(0, +q.sup); slots(turn); } else { view.ndrill = view.ndrill.slice(0, +q.nup); noout(turn); }
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if ($('.menu')) { closeMenu(); filters(); } $('#tip').hidden = true; } if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.slot) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
document.addEventListener('change', function (e) { if (e.target.id !== 'date') return; var v = e.target.value; if (!v || v < FIRST || v > today()) return; S.date = v; S.o = null; S.g = []; reset(); filters(); body(); });
document.addEventListener('mousemove', function (e) { var t = $('#tip'), x = e.target.closest && e.target.closest('[data-tip]'); if (!x) { t.hidden = true; return; } t.textContent = x.dataset.tip; t.hidden = false; var w = t.offsetWidth, h = t.offsetHeight; t.style.left = Math.max(4, Math.min(innerWidth - w - 8, e.clientX + 14)) + 'px'; t.style.top = (e.clientY + 16 + h > innerHeight ? e.clientY - h - 10 : e.clientY + 16) + 'px'; });
window.addEventListener('hashchange', function () { closeMenu(); draw(); window.scrollTo(0, 0); });
var w0 = innerWidth; window.addEventListener('resize', function () { if (innerWidth !== w0) { w0 = innerWidth; if (view.page === 'timein' && $('#in') && !view.slot) slots(turn); } });

$('#foot').innerHTML = 'Source: public attendance reports on <a href="https://sgsw.ap.gov.in" rel="noopener">sgsw.ap.gov.in</a>, fetched when you open or change a page. This is not an official government website; SGSW’s own site is the authority for these figures.';
// open on today once at least 80% of SGSW have submitted, otherwise on the previous working day
var t0 = today(), y0 = iso(Date.parse(t0) - 864e5); if (new Date(y0 + 'T00:00:00Z').getUTCDay() === 0) y0 = iso(Date.parse(t0) - 2 * 864e5);
S.date = t0; label('Loading…'); $('#page').innerHTML = '<div class="panel">' + wait('Getting the latest figures from SGSW…') + '</div>';
var ready = get('districts').then(function (a) { D = a; a.forEach(function (d) { DNAME[d[0]] = d[1]; }); });
Promise.all([day(t0).catch(function () { return {}; }), day(y0).catch(function () { return {}; }), ready.catch(function () { })]).then(function (r) {
  var a = 0, b = 0; Object.keys(r[0]).forEach(function (c) { a += r[0][c][12]; b += r[0][c][0]; }); S.date = b && a / b >= 0.8 ? t0 : y0;
  if (!D.length) D = Object.keys(DNAME).map(function (c) { return [+c, DNAME[c]]; }).sort(function (x, y) { return x[1] < y[1] ? -1 : 1; });
  draw();
});
})();
