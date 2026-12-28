/* Arnold Fit v4 — native-feeling iPhone workout app. */
'use strict';
(function () {
  const AF = window.AF;
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ACTS = { hockey: 'Hockey', mtb: 'Mountain bike', walk: 'Walk', run: 'Run', other: 'Other' };
  const CHECK3 = [{ id: 'steps', label: '10k Steps' }, { id: 'workout', label: 'Workout' }, { id: 'bible', label: 'Bible' }];
  const UI = { tab: 'today', logging: false, mode: null, logDate: null, editDate: null, edit: null, item: null, swapEi: null, swapQ: '', swapAlways: false, customName: '', sessionId: null, summaryId: null, chart: null, act: null, actMin: '', actNote: '', editId: null, dateCursor: null, pickMuscle: null, every: false };
  let S, PE, unit = 'lb', saveTimer = null, audioCtx = null, navApplying = false;

  const $ = sel => document.querySelector(sel);
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2400);
  }
  function haptic(p) {
    if (S.settings && S.settings.haptics === false) return;
    try { if (navigator.vibrate) navigator.vibrate(p || 12); } catch (e) {}
  }
  function beep() {
    if (S.settings && S.settings.sound === false) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = audioCtx || new Ctx();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = 740; g.gain.value = 0.03;
      o.connect(g); g.connect(audioCtx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.22);
      o.stop(audioCtx.currentTime + 0.24);
    } catch (e) {}
  }
  function saveStore() {
    clearTimeout(saveTimer);
    try { localStorage.setItem(AF.STORE_KEY, JSON.stringify(S)); }
    catch (e) { toast('Could not save on this phone'); }
  }
  function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(saveStore, 200); }
  function savePlan() {
    try { PE.updated = Date.now(); localStorage.setItem(AF.PLAN_KEY, JSON.stringify(PE)); }
    catch (e) { toast('Could not save the plan'); }
  }

  function exId(e) { return e.ex || e.id; }
  function exMode(e) { return e.mode || (AF.resolveEx(exId(e), PE).mode) || 'sets'; }
  function exLo(e) { return e.lo != null ? e.lo : 5; }
  function exHi(e) { return e.hi != null ? e.hi : 8; }
  function exName(e) { return e.name || AF.resolveEx(exId(e), PE).n; }
  function isLift(w) {
    if (!w || !w.endedAt) return false;
    if (w.kind === 'active' || w.kind === 'hockey' || w.kind === 'cardio') return false;
    return w.kind === 'lift' || w.place === 'crunch' || (w.exercises || []).some(e => (e.sets || []).some(s => s.done && (s.w || s.r)));
  }
  function isActivity(w) { return !!(w && w.endedAt && (w.kind === 'active' || w.kind === 'hockey' || w.kind === 'cardio')); }
  function logsOn(k) {
    return (S.workouts || []).filter(w => w && w.date === k && w.endedAt).sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0));
  }
  function viewDate() {
    const t = AF.today();
    return UI.logDate && UI.logDate <= t ? UI.logDate : t;
  }
  function shortDate(k) {
    const d = AF.pkey(k);
    return AF.DOW[AF.dowMon(k)] + ', ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getDate();
  }
  function readingLine(k) { return (AF.bibleReading(k) || '').replace(/ & /g, ' · '); }
  function checkOn(k, id) {
    const c = (S.checks && S.checks[k]) || {};
    if (id === 'workout') {
      if (c.workout === false) return false;
      if (c.workout === true) return true;
      return logsOn(k).some(w => isLift(w) || isActivity(w));
    }
    return !!c[id];
  }
  function checkCount(k) { return CHECK3.filter(x => checkOn(k, x.id)).length; }
  function dayScore(k) { return AF.scoreFromCount(checkCount(k)); }
  function markWorkout(k) {
    if (!k) return;
    if (!S.checks || typeof S.checks !== 'object') S.checks = {};
    S.checks[k] = S.checks[k] || {};
    S.checks[k].workout = true;
  }
  function firstCheckDay() {
    const dates = {};
    Object.keys(S.checks || {}).forEach(k => { if (/^\d{4}-\d{2}-\d{2}$/.test(k)) dates[k] = 1; });
    (S.workouts || []).forEach(w => { if (w && w.endedAt && w.date) dates[w.date] = 1; });
    return Object.keys(dates).sort().find(k => checkCount(k) > 0) || null;
  }
  function rollStats(end) {
    const first = firstCheckDay();
    return {
      d7: AF.rollAverage(end, 7, first, dayScore),
      d30: AF.rollAverage(end, 30, first, dayScore),
      won: AF.daysWon(first, end, dayScore),
    };
  }
  function buildEx(it, date) {
    const lib = AF.resolveEx(it.id, PE);
    const last = AF.lastPerf(S.workouts, it.id, date || viewDate());
    const filled = AF.prefill(it, last, unit, PE);
    if (last && last.sets) {
      filled.sets.forEach((s, i) => {
        const prev = last.sets[i] || last.sets[last.sets.length - 1];
        if (!prev) return;
        if (prev.w != null) s.w = +prev.w;
        if (prev.r != null) s.r = +prev.r;
      });
    }
    return {
      ex: it.id, id: it.id, name: lib.n, muscle: lib.m, mode: it.mode || lib.mode || 'sets',
      side: it.side || lib.side || '', dose: it.dose || lib.dose || '',
      reps: [it.lo, it.hi], lo: it.lo, hi: it.hi, planned: filled.sets.length,
      rest: lib.rest || 90, cue: lib.cue || '', sets: filled.sets, sug: filled.sug || null,
    };
  }
  function buildWorkout(k, day) {
    return {
      id: AF.uid(), date: k, sessionKey: k + ':' + (day.code || 'X'),
      title: day.title, kind: day.kind, code: day.code, place: day.place || null, note: day.note || '',
      startedAt: Date.now(), endedAt: null,
      exercises: (day.items || []).map(it => buildEx(it, k)),
      optional: (day.optional || []).map(it => buildEx(it, k)),
    };
  }
  function dayByCode(code) {
    const t = (PE.fit.template || []).find(d => d && d.code === code);
    return t ? AF.normalizeDay(AF.clone(t), PE) : null;
  }
  function sessionTitle(k, day) {
    if (k === '2026-12-29') return 'Travel / Walk';
    return day.title;
  }
  function sessionSub(k, day) {
    const meta = AF.ohioMeta(k);
    if (meta && meta.gym) return 'Ohio ' + meta.gym;
    if (day.kind === 'rest') return day.note || 'Rest';
    if (day.kind === 'active') return day.note || 'Log a walk or activity';
    const n = (day.items || []).length;
    return n ? n + ' exercises' : '';
  }

  function openLog() {
    const fresh = !UI.logging;
    UI.logging = true;
    UI.tab = 'today';
    if (fresh && !navApplying) history.pushState(snapshot(), '');
    render();
  }
  function startDay(k, day) {
    if (!day) return;
    if (day.kind === 'rest') return openActive(k, null);
    if (day.kind === 'active' || day.kind === 'hockey') {
      const meta = AF.ohioMeta(k);
      return openActive(k, meta && meta.walk ? 'walk' : (day.kind === 'hockey' ? 'hockey' : null), meta && meta.walkMin);
    }
    if (S.active && S.active.date === k) return openLog();
    if (S.active && !confirm('Discard the open workout and start this one?')) return;
    const doneLift = logsOn(k).find(isLift);
    if (doneLift && day.kind === 'lift' && !confirm('You already logged ' + doneLift.title + '. Start another?')) return;
    S.active = buildWorkout(k, day);
    saveStore();
    haptic(15);
    openLog();
  }
  function openActive(k, preset, mins) {
    UI.editDate = k || viewDate();
    UI.editId = null;
    UI.act = preset || null;
    UI.actMin = mins ? String(mins) : '';
    UI.actNote = '';
    openMode('active');
  }
  function logActive() {
    const k = UI.editDate || viewDate();
    const id = UI.act;
    if (!id || !ACTS[id]) { toast('Pick what you did'); return; }
    const minsRaw = (document.getElementById('actMin') || {}).value;
    const note = ((document.getElementById('actNote') || {}).value || '').trim();
    const mins = minsRaw == null || String(minsRaw).trim() === '' ? null : Math.round(+minsRaw);
    if (mins != null && !(mins > 0 && mins < 600)) { toast('Check the minutes'); return; }
    const title = ACTS[id];
    const w = {
      id: UI.editId || AF.uid(), date: k, sessionKey: k + ':ACT-' + id, title: title, kind: 'active', code: 'ACT', place: 'off', activity: id, note: note,
      startedAt: Date.now() - (mins || 0) * 60000, endedAt: Date.now(),
      exercises: mins ? [{ ex: 'act_' + id, name: title, mode: 'min', sets: [{ w: null, r: mins, done: true }], planned: 1 }] : [],
      summary: { durMin: mins || 0, sets: 0 },
    };
    const ix = UI.editId ? S.workouts.findIndex(x => x.id === UI.editId) : -1;
    if (ix >= 0) S.workouts[ix] = w; else S.workouts.push(w);
    UI.editId = null;
    markWorkout(k);
    UI.mode = null;
    if (!navApplying) history.replaceState(snapshot(), '');
    saveStore();
    haptic([16, 30, 16]);
    render();
    toast(title + ' logged');
  }

  function readLogInputs() { document.querySelectorAll('#log input[data-f]').forEach(applyLogInput); }
  function applyLogInput(t) {
    if (!S.active) return;
    const e = S.active.exercises[+t.dataset.ei];
    const s = e && e.sets[+t.dataset.si];
    if (!s) return;
    if (t.dataset.f === 'w') s.w = AF.wIn(t.value, unit);
    if (t.dataset.f === 'r') s.r = t.value === '' ? null : +t.value;
  }
  function unfinished(w) { return (w.exercises || []).some(e => (e.sets || []).some(s => !s.done)); }
  function restLeft() {
    if (!S.active || !S.active.restEnd) return null;
    return (S.active.restEnd - Date.now()) / 1000;
  }
  function startRest(sec) {
    if (!S.active || !sec) return;
    S.active.restEnd = Date.now() + sec * 1000;
    S.active.restTotal = sec;
    S.active.restFired = false;
    saveSoon();
    paintRest();
  }
  function paintRest() {
    const host = $('#rest');
    if (!host) return;
    const rem = restLeft();
    if (rem == null || !UI.logging) { host.classList.remove('on'); host.innerHTML = ''; return; }
    host.classList.add('on');
    host.innerHTML = '<div class="tm" id="tm">' + (rem > 0 ? AF.fmtTime(Math.ceil(rem)) : 'Go') + '</div>'
      + '<button data-a="restAdj" data-v="-15">−15s</button><button data-a="restAdj" data-v="15">+15s</button>'
      + '<button class="skip" data-a="restSkip">Skip</button>';
  }
  function tick() {
    const el = $('#elapsed');
    if (el && S.active) el.textContent = AF.fmtTime((Date.now() - S.active.startedAt) / 1000);
    const rem = restLeft();
    if (rem == null) return;
    const tm = $('#tm');
    if (tm) tm.textContent = rem > 0 ? AF.fmtTime(Math.ceil(rem)) : 'Go';
    if (rem <= 0 && S.active && !S.active.restFired) {
      S.active.restFired = true;
      saveSoon();
      beep();
      haptic([200, 80, 200]);
      setTimeout(() => {
        if (S.active && S.active.restFired && restLeft() != null && restLeft() <= 0) {
          S.active.restEnd = null;
          saveSoon();
          paintRest();
        }
      }, 2500);
    }
  }
  function volumeOf(w) {
    let v = 0;
    (w.exercises || []).forEach(e => {
      const mode = e.mode || 'sets';
      if (mode !== 'sets' && mode !== 'side') return;
      (e.sets || []).forEach(s => { if (s.done && s.w && s.r) v += (+s.w) * (+s.r); });
    });
    return Math.round(v);
  }
  function prsOf(w) {
    const out = [];
    (w.exercises || []).forEach(e => {
      const id = exId(e);
      const done = (e.sets || []).filter(s => s.done && s.w && s.r);
      if (!done.length) return;
      const best = done.reduce((a, s) => (+s.w * (1 + +s.r / 30)) > (+a.w * (1 + +a.r / 30)) ? s : a, done[0]);
      let prevW = 0;
      (S.workouts || []).forEach(o => {
        if (!o.endedAt || o.id === w.id) return;
        if (w.date && (o.date > w.date || (o.date === w.date && (o.endedAt || 0) > (w.endedAt || 0)))) return;
        (o.exercises || []).forEach(x => {
          if ((x.ex || x.id) !== id) return;
          (x.sets || []).forEach(s => { if (s.done && s.w) prevW = Math.max(prevW, +s.w); });
        });
      });
      if (prevW && +best.w > prevW + 0.01) out.push(exName(e) + ' · ' + AF.wOut(best.w, unit) + ' ' + AF.unitLabel(unit));
    });
    return out;
  }
  function finish() {
    readLogInputs();
    const w = S.active;
    if (!w) return;
    const any = (w.exercises || []).some(e => (e.sets || []).some(s => s.done));
    if (!any && !confirm('Nothing checked yet. Finish anyway?')) return;
    w.endedAt = Date.now();
    const sets = (w.exercises || []).reduce((n, e) => n + (e.sets || []).filter(s => s.done).length, 0);
    const mins = Math.round((w.endedAt - w.startedAt) / 60000);
    w.summary = { durMin: mins > 0 ? mins : 0, sets: sets, volume: volumeOf(w), prs: prsOf(w) };
    markWorkout(w.date);
    S.workouts.push(w);
    S.active = null;
    UI.logging = false;
    saveStore();
    UI.mode = 'summary';
    UI.summaryId = w.id;
    if (!navApplying) history.replaceState(snapshot(), '');
    haptic([18, 40, 18]);
    render();
  }

  function scoreCard(k) {
    const score = dayScore(k);
    const roll = rollStats(AF.today());
    return '<section class="score s' + score + '" aria-label="Daily score ' + score + ' of 100">'
      + '<div class="sky" aria-hidden="true"><i class="sun"></i><i class="horizon"></i></div>'
      + '<div class="scoreline"><b>' + score + '</b>' + (score === 100 ? '<span class="won">DAY WON</span>' : '') + '</div>'
      + '<div class="metrics">7-Day ' + roll.d7 + ' · 30-Day ' + roll.d30 + ' · Days Won ' + roll.won + '</div>'
      + '</section>';
  }
  function checksCard(k) {
    return '<section class="group">' + CHECK3.map(x => {
      const on = checkOn(k, x.id);
      const sub = x.id === 'bible' && readingLine(k) ? '<small>' + esc(readingLine(k)) + '</small>' : '';
      return '<button class="check ' + (on ? 'on' : '') + '" data-a="check3" data-id="' + x.id + '" data-date="' + k + '" aria-pressed="' + (on ? 'true' : 'false') + '"><span class="dot">' + CHECK + '</span><span class="grow"><b>' + x.label + '</b>' + sub + '</span></button>';
    }).join('') + '</section>';
  }
  function viewToday() {
    const k = viewDate();
    const day = AF.dayFor(PE, k);
    const activeHere = S.active && S.active.date === k;
    const title = sessionTitle(k, day);
    let cta = 'Start ' + title;
    let act = 'start';
    if (activeHere) { cta = 'Resume ' + (S.active.title || title); act = 'resume'; }
    else if (day.kind === 'active' || k === '2026-12-29') { cta = 'Log Walk'; act = 'logWalk'; }
    else if (day.kind === 'rest') { cta = 'Log activity'; act = 'logSheet'; }
    let h = '<header class="top"><h1>Today</h1><button class="datepill" data-a="pickDate">' + esc(shortDate(k)) + ' ▾</button></header>';
    if (k !== AF.today()) h += '<p class="fine">Viewing a past day.</p>';
    h += scoreCard(k);
    h += checksCard(k);
    h += '<section class="session"><h2>' + esc(title) + '</h2><p>' + esc(sessionSub(k, day)) + '</p>';
    h += '<button class="go" data-a="' + act + '">' + esc(cta) + '</button></section>';
    h += '<div class="links"><button data-a="different">Switch day</button><button data-a="logSheet">Log activity</button></div>';
    if (S.active && !activeHere) h += '<button class="go alt" data-a="resume">Resume ' + esc(S.active.title || 'workout') + '</button>';
    return h;
  }

  function templateIndex(code) {
    return (PE.fit.template || []).findIndex(d => d && d.code === code);
  }
  function viewTrain() {
    let h = '<header class="top"><h1>Train</h1></header>';
    ['PUSH', 'PULL', 'LEGS', 'ARMS'].forEach(code => {
      const i = templateIndex(code);
      const day = i >= 0 ? AF.normalizeDay(AF.clone(PE.fit.template[i]), PE) : dayByCode(code);
      if (!day) return;
      const n = (day.items || []).length;
      h += '<div class="trainrow" style="margin:0 0 8px"><button class="choice" data-a="openSplit" data-code="' + code + '"><b>' + esc(day.title) + '</b><small><span class="pill">' + AF.DOW[i] + '</span> · ' + n + ' exercises</small></button>';
      h += '<button class="startmini" data-a="startCode" data-code="' + code + '">Start</button></div>';
    });
    h += '<button class="choice" data-a="logSheet"><b>Log activity</b><small>Hockey, bike, walk, run, or other</small></button>';
    return h;
  }

  function exerciseOptions() {
    const ids = [], seen = {};
    (S.workouts || []).forEach(w => {
      if (!w.endedAt) return;
      (w.exercises || []).forEach(e => {
        const id = exId(e);
        if (!id || seen[id] || String(id).indexOf('act_') === 0) return;
        const mode = e.mode || 'sets';
        if (mode !== 'sets' && mode !== 'side') return;
        if (!(e.sets || []).some(s => s && s.done && s.w)) return;
        seen[id] = 1;
        ids.push(id);
      });
    });
    return ids;
  }
  function chartSVG(pts, mode) {
    const W = 320, H = 160, L = 36, R = 12, T = 16, B = 26;
    const ys = pts.map(p => mode === 'w' ? +p.w : +p.r);
    const xs = pts.map(p => +AF.pkey(p.date));
    const minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
    let minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    if (minY === maxY) { minY -= mode === 'w' ? 5 : 1; maxY += mode === 'w' ? 5 : 1; }
    const y0 = minY - (maxY - minY) * 0.18, y1 = maxY + (maxY - minY) * 0.22;
    const X = t => L + (maxX === minX ? (W - L - R) / 2 : (t - minX) / (maxX - minX) * (W - L - R));
    const Y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + X(xs[i]).toFixed(1) + ',' + Y(ys[i]).toFixed(1)).join(' ');
    const dots = pts.map((p, i) => '<circle cx="' + X(xs[i]).toFixed(1) + '" cy="' + Y(ys[i]).toFixed(1) + '" r="4"></circle>').join('');
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Top weight over time"><path d="' + d + '"/><g>' + dots + '</g><text x="2" y="14">' + esc(mode === 'w' ? AF.wOut(maxY, unit) : String(maxY)) + '</text><text x="' + L + '" y="' + (H - 6) + '">' + esc(AF.fmtMon(pts[0].date)) + '</text><text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end">' + esc(AF.fmtMon(pts[pts.length - 1].date)) + '</text></svg>';
  }
  function heatMonth(k) {
    const d = AF.pkey(k);
    const y = d.getFullYear(), m = d.getMonth(), days = new Date(y, m + 1, 0).getDate();
    const start = (new Date(y, m, 1).getDay() + 6) % 7;
    let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => '<b>' + x + '</b>').join('');
    for (let i = 0; i < start; i++) cells += '<i></i>';
    for (let day = 1; day <= days; day++) {
      const key = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      const future = key > AF.today();
      const score = dayScore(key);
      cells += '<button class="day ' + (score ? 'p' + score : '') + (key === AF.today() ? ' now' : '') + (future ? ' future' : '') + '" data-a="openPast" data-date="' + key + '"' + (future ? ' disabled' : '') + '>' + day + '</button>';
    }
    return '<section class="group" style="padding:12px"><div class="heat">' + cells + '</div></section>';
  }
  function viewProgress() {
    const k = AF.today();
    const roll = rollStats(k);
    const lifts = AF.crunchSet(S, AF.weekStart(k)).size;
    const ids = exerciseOptions();
    if (!UI.chart || ids.indexOf(UI.chart) < 0) UI.chart = ids[0] || null;
    let h = '<header class="top"><h1>Progress</h1></header>';
    h += '<div class="stats"><div class="stat"><b>' + roll.d7 + '</b><span>Rolling 7-Day</span></div><div class="stat"><b>' + roll.d30 + '</b><span>Rolling 30-Day</span></div><div class="stat"><b>' + roll.won + '</b><span>Days Won</span></div><div class="stat"><b>' + lifts + '/4</b><span>This Week</span></div></div>';
    h += '<h2>Consistency</h2>' + heatMonth(k);
    h += '<h2>Strength</h2>';
    if (!ids.length) h += '<section class="group" style="padding:16px"><p class="muted">Log a lift and the chart starts here.</p></section>';
    else {
      const id = UI.chart, pts = AF.topSeries(S.workouts, id), mode = AF.chartValue(pts);
      const best = pts.filter(p => p.w > 0).reduce((a, p) => Math.max(a, p.w), 0);
      h += '<section class="group" style="padding:12px"><div class="chips">' + ids.map(x => '<button data-a="pickChart" data-id="' + esc(x) + '" class="' + (x === id ? 'on' : '') + '">' + esc(AF.resolveEx(x, PE).n) + '</button>').join('') + '</div>';
      h += pts.length && mode ? chartSVG(pts, mode) : '<p class="muted">No numbers yet.</p>';
      if (best) h += '<div class="pr">PR ' + esc(AF.wOut(best, unit) + ' ' + AF.unitLabel(unit)) + '</div>';
      h += '</section>';
    }
    return h;
  }

  function prevLabel(e, si) {
    const last = AF.lastPerf(S.workouts, exId(e), S.active && S.active.date);
    const s = last && last.sets[si];
    if (!s) return '—';
    const mode = exMode(e);
    if (mode === 'hold') return (s.r == null ? '—' : s.r + 's');
    if (mode === 'dist') return (s.r == null ? '—' : s.r + ' yd');
    if (!s.w) return s.r == null ? '—' : String(s.r);
    return AF.wOut(s.w, unit) + ' × ' + (s.r == null ? '—' : s.r);
  }
  function exerciseCard(e, ei) {
    const mode = exMode(e);
    const lib = AF.resolveEx(exId(e), PE);
    const rx = AF.prescript({ id: exId(e), sets: e.planned || (e.sets || []).length, lo: exLo(e), hi: exHi(e), mode: mode, side: e.side || lib.side || '', dose: e.dose || lib.dose || '' }, unit, PE);
    const counted = mode === 'sets' || mode === 'side' || mode === 'hold' || mode === 'dist';
    const showWeight = (mode === 'sets' || mode === 'side') && !lib.nowt;
    let h = '<article class="ex" id="ex-' + ei + '"><div class="exhead"><div class="grow"><h3>' + esc(exName(e)) + '</h3><p>' + esc(rx) + '</p></div>';
    if (counted) h += '<button class="swap" data-a="openSwap" data-ei="' + ei + '" aria-label="Swap">⇄</button>';
    h += '</div>';
    if (mode === 'check') {
      const on = e.sets[0] && e.sets[0].done;
      h += '<button class="checkbig ' + (on ? 'on' : '') + '" data-a="toggleSet" data-ei="' + ei + '" data-si="0">' + (on ? 'Done' : 'Mark done') + '</button>';
    } else if (mode === 'min') {
      const s = e.sets[0] || { r: '', done: false };
      h += '<div class="setrow nowt"><span class="sn">1</span><span class="prev">' + esc(prevLabel(e, 0)) + '</span><input inputmode="numeric" data-f="r" data-ei="' + ei + '" data-si="0" value="' + (s.r == null ? '' : esc(s.r)) + '" aria-label="Minutes"><button class="tick ' + (s.done ? 'on' : '') + '" data-a="toggleSet" data-ei="' + ei + '" data-si="0" aria-label="Complete">' + CHECK + '</button></div>';
    } else {
      h += '<div class="sethead' + (showWeight ? '' : ' nowt') + '"><span></span><span>Previous</span>' + (showWeight ? '<span>' + AF.unitLabel(unit) + '</span>' : '') + '<span>' + (mode === 'hold' ? 'Sec' : 'Reps') + '</span><span></span></div>';
      (e.sets || []).forEach((s, si) => {
        h += '<div class="setrow' + (showWeight ? '' : ' nowt') + (s.done ? ' done' : '') + '"><span class="sn">' + (si + 1) + '</span><span class="prev">' + esc(prevLabel(e, si)) + '</span>'
          + (showWeight ? '<input inputmode="decimal" data-f="w" data-ei="' + ei + '" data-si="' + si + '" value="' + esc(AF.wOut(s.w, unit)) + '" aria-label="Weight set ' + (si + 1) + '">' : '')
          + '<input inputmode="numeric" data-f="r" data-ei="' + ei + '" data-si="' + si + '" value="' + (s.r == null ? '' : esc(s.r)) + '" aria-label="Reps set ' + (si + 1) + '">'
          + '<button class="tick ' + (s.done ? 'on' : '') + '" data-a="toggleSet" data-ei="' + ei + '" data-si="' + si + '" aria-label="Complete set ' + (si + 1) + '">' + CHECK + '</button></div>';
      });
      h += '<button class="addset" data-a="addSet" data-ei="' + ei + '">+ Add set</button>';
    }
    return h + '</article>';
  }
  function paintLog() {
    const log = $('#log');
    if (!UI.logging || !S.active) {
      log.classList.add('hidden');
      log.innerHTML = '';
      paintRest();
      return;
    }
    const sc = log.querySelector('.logscroll');
    const y = sc ? sc.scrollTop : 0;
    const w = S.active;
    let body = '<header class="loghead"><button class="back" data-a="navBack">‹ Back</button><div class="grow"><div class="logtitle">' + esc(w.title) + '</div><div class="logmeta"><span id="elapsed">' + AF.fmtTime((Date.now() - w.startedAt) / 1000) + '</span></div></div><button class="finish" data-a="finish">Finish</button></header>';
    body += '<div class="logscroll">';
    (w.exercises || []).forEach((e, ei) => { body += exerciseCard(e, ei); });
    body += '<button class="go alt" data-a="addDuring">Add exercise</button></div>';
    log.classList.remove('hidden');
    log.innerHTML = body;
    const sc2 = log.querySelector('.logscroll');
    if (sc2) sc2.scrollTop = y;
    paintRest();
  }

  function sheetShell(html) {
    return '<div class="backdrop" data-a="navBack"></div><div class="sheet" role="dialog"><div class="grab"></div><button class="back" data-a="navBack">‹ Back</button>' + html + '</div>';
  }
  function paintSheet() {
    const root = $('#sheet');
    const prev = root.querySelector('.sheet');
    const y = prev ? prev.scrollTop : 0;
    const html = sheetHTML();
    if (!html) { closeSheet(true); return; }
    root.classList.add('on');
    document.body.classList.add('sheet-open');
    root.innerHTML = sheetShell(html);
    if (!navApplying && UI.mode && (!history.state || history.state.mode !== UI.mode)) history.pushState(snapshot(), '');
    const sc = root.querySelector('.sheet');
    if (sc) sc.scrollTop = y;
  }
  function hideSheet() {
    const root = $('#sheet');
    root.classList.remove('on');
    root.innerHTML = '';
    document.body.classList.remove('sheet-open');
  }
  function closeSheet(silent) {
    UI.mode = null;
    hideSheet();
    if (!silent) render();
  }
  function openMode(mode) { UI.mode = mode; paintSheet(); }
  function sheetHTML() {
    if (UI.mode === 'summary') return summaryHTML();
    if (UI.mode === 'session') return sessionHTML();
    if (UI.mode === 'swap' || UI.mode === 'addlog') return swapHTML();
    if (UI.mode === 'active') return activeHTML();
    if (UI.mode === 'different') return differentHTML();
    if (UI.mode === 'dates') return datesHTML();
    if (UI.mode === 'day') return dayHTML();
    if (UI.mode === 'item') return itemHTML();
    if (UI.mode === 'move') return moveHTML();
    if (UI.mode === 'add') return addHTML();
    if (UI.mode === 'planSwap') return planSwapHTML();
    if (UI.mode === 'past') return pastHTML();
    return '';
  }
  function summaryHTML() {
    const w = (S.workouts || []).find(x => x.id === UI.summaryId);
    if (!w) return '';
    const sm = w.summary || {};
    const vol = sm.volume ? (unit === 'kg' ? Math.round(sm.volume / 2.20462) : sm.volume) : 0;
    let h = '<p class="muted">Session complete</p><h3>' + esc(w.title || 'Workout') + '</h3>';
    h += '<div class="stats"><div class="stat"><b>' + (sm.sets || 0) + '</b><span>Sets</span></div><div class="stat"><b>' + (vol ? vol.toLocaleString('en-US') : '0') + '</b><span>Volume ' + AF.unitLabel(unit) + '</span></div></div>';
    if (sm.prs && sm.prs.length) h += '<div class="pr">New PR · ' + esc(sm.prs.join(' · ')) + '</div>';
    h += '<button class="go" data-a="closeSheet">Done</button>';
    return h;
  }
  function sessionBody(w) {
    if (!(w.exercises || []).length) return '<p class="muted">Logged.</p>';
    return '<ul class="recap">' + w.exercises.map(e => {
      const done = (e.sets || []).filter(s => s.done);
      let detail = 'Not logged';
      if (done.length && exMode(e) === 'check') detail = 'Done';
      else if (done.length && exMode(e) === 'min') detail = done[0].r + ' min';
      else if (done.length) detail = done.map(s => (s.w ? AF.wOut(s.w, unit) : 'BW') + '×' + (s.r == null ? '—' : s.r)).join(' · ');
      return '<li><b>' + esc(exName(e)) + '</b><span>' + esc(detail) + '</span></li>';
    }).join('') + '</ul>';
  }
  function sessionHTML() {
    const w = (S.workouts || []).find(x => x.id === UI.sessionId);
    if (!w) return '';
    return '<p class="muted">' + esc(AF.fmtLong(w.date)) + '</p><h3>' + esc(w.title || 'Workout') + '</h3>' + sessionBody(w)
      + '<button class="go" data-a="editSession">Edit</button><button class="texty danger" data-a="deleteSession">Delete</button>';
  }
  function swapHTML() {
    const adding = UI.mode === 'addlog';
    const e = !adding && S.active && S.active.exercises[UI.swapEi];
    if (!adding && !e) return '';
    const day = { code: S.active && S.active.code };
    const q = (UI.swapQ || '').trim().toLowerCase();
    const base = e ? AF.alternatives(exId(e), day, PE).filter(id => id !== exId(e)) : Object.keys(AF.LIB);
    const pool = q ? Object.keys(AF.LIB).filter(id => AF.LIB[id].n.toLowerCase().indexOf(q) >= 0 || (AF.LIB[id].m || '').toLowerCase().indexOf(q) >= 0) : base;
    let h = '<h3>' + (adding ? 'Add exercise' : 'Swap') + '</h3>';
    if (!adding) h += '<div class="seg"><button class="' + (UI.swapAlways ? '' : 'on') + '" data-a="swapScope" data-v="0">Just today</button><button class="' + (UI.swapAlways ? 'on' : '') + '" data-a="swapScope" data-v="1">Always</button></div>';
    h += '<label class="field">Search<input data-swapq="1" value="' + esc(UI.swapQ || '') + '" placeholder="Bench, row, curl"></label>';
    pool.slice(0, 14).forEach(id => {
      const lib = AF.LIB[id] || AF.resolveEx(id, PE);
      h += '<button class="choice" data-a="' + (adding ? 'addDuringEx' : 'doSwap') + '" data-id="' + esc(id) + '"><b>' + esc(lib.n) + '</b><small>' + esc([lib.m, lib.eq].filter(Boolean).join(' · ')) + '</small></button>';
    });
    h += '<label class="field">Custom exercise<input id="customName" value="' + esc(UI.customName || '') + '" placeholder="Name it"></label>';
    h += '<button class="go alt" data-a="addCustom">Add custom</button>';
    return h;
  }
  function activeHTML() {
    let h = '<h3>Log activity</h3><div class="acts">';
    Object.keys(ACTS).forEach(id => { h += '<button class="act ' + (UI.act === id ? 'on' : '') + '" data-a="pickAct" data-act="' + id + '">' + ACTS[id] + '</button>'; });
    h += '</div><label class="field">Minutes<input id="actMin" inputmode="numeric" placeholder="Optional" value="' + esc(UI.actMin || '') + '"></label>';
    h += '<label class="field">Note<input id="actNote" placeholder="Optional" value="' + esc(UI.actNote || '') + '"></label>';
    h += '<button class="go" data-a="logActive">Log it</button>';
    return h;
  }
  function differentHTML() {
    const opts = [['PUSH', 'Push'], ['PULL', 'Pull'], ['LEGS', 'Legs'], ['ARMS', 'Arms']];
    let h = '<h3>Switch day</h3><p class="fine">Today only. The plan stays.</p>';
    opts.forEach(o => { h += '<button class="choice" data-a="startCode" data-code="' + o[0] + '"><b>' + o[1] + '</b></button>'; });
    return h;
  }
  function datesHTML() {
    const t = AF.today();
    const cursor = UI.dateCursor || viewDate();
    const d = AF.pkey(cursor);
    const y = d.getFullYear(), m = d.getMonth(), days = new Date(y, m + 1, 0).getDate();
    const start = (new Date(y, m, 1).getDay() + 6) % 7;
    let cells = '';
    for (let i = 0; i < start; i++) cells += '<i></i>';
    for (let day = 1; day <= days; day++) {
      const key = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      const future = key > t;
      cells += '<button class="' + (key === viewDate() ? 'now' : '') + (future ? ' future' : '') + '" data-a="setDate" data-date="' + key + '"' + (future ? ' disabled' : '') + '>' + day + '</button>';
    }
    return '<h3>Pick a day</h3><div class="row"><button class="back" data-a="dateNav" data-n="-1">‹</button><b>' + ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m] + ' ' + y + '</b><button class="back" data-a="dateNav" data-n="1">›</button></div><div class="cals">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => '<b>' + x + '</b>').join('') + cells + '</div>';
  }
  function ensureEdit() {
    if (!UI.edit || UI.editDate == null) return;
    if (!UI.edit.items) UI.edit = AF.dayFor(PE, UI.editDate);
  }
  function dayHTML() {
    ensureEdit();
    const day = UI.edit, k = UI.editDate;
    let h = '<p class="muted">' + esc(AF.fmtLong(k)) + '</p><h3>' + esc(day.title) + '</h3>';
    (day.items || []).forEach((it, i) => {
      const lib = AF.resolveEx(it.id, PE);
      h += '<button class="editrow" data-a="editItem" data-i="' + i + '"><span class="grow"><b>' + esc(lib.n) + '</b><small>' + esc(AF.prescript(it, unit, PE)) + '</small></span><span>›</span></button>';
    });
    if (day.kind === 'lift') h += '<button class="go alt" data-a="openAdd">Add exercise</button>';
    h += '<button class="choice" data-a="openMove"><b>Move day</b></button>';
    h += '<button class="go" data-a="startEdit">Start</button>';
    return h;
  }
  function itemHTML() {
    ensureEdit();
    const it = UI.edit.items[UI.item];
    if (!it) return '';
    const lib = AF.resolveEx(it.id, PE);
    let h = '<h3>' + esc(lib.n) + '</h3>';
    h += '<div class="stepper"><span>Sets</span><button data-a="step" data-key="sets" data-by="-1">−</button><b>' + it.sets + '</b><button data-a="step" data-key="sets" data-by="1">+</button></div>';
    h += '<div class="stepper"><span>Target</span><button data-a="step" data-key="lo" data-by="-1">−</button><b>' + it.lo + '</b><button data-a="step" data-key="lo" data-by="1">+</button></div>';
    h += '<button class="choice" data-a="openSwapPlan"><b>Swap exercise</b></button>';
    return h;
  }
  function moveHTML() {
    const k = UI.editDate;
    const ws = AF.weekStart(k);
    let h = '<h3>Move ' + AF.DOW[AF.dowMon(k)] + '</h3><div class="seg"><button class="' + (UI.every ? '' : 'on') + '" data-a="scope" data-v="0">This week</button><button class="' + (UI.every ? 'on' : '') + '" data-a="scope" data-v="1">Every week</button></div>';
    for (let i = 0; i < 7; i++) {
      const d = AF.addDays(ws, i);
      if (d === k) continue;
      h += '<button class="choice" data-a="doMove" data-date="' + d + '"><b>' + AF.DOW[i] + ' ' + AF.pkey(d).getDate() + '</b><small>' + esc(AF.dayFor(PE, d).title) + '</small></button>';
    }
    return h;
  }
  function addHTML() {
    ensureEdit();
    if (UI.pickMuscle) {
      const g = AF.libraryGroups(UI.edit).find(x => x.m === UI.pickMuscle);
      let h = '<h3>' + esc(UI.pickMuscle) + '</h3>';
      (g ? g.ids : []).forEach(id => {
        const lib = AF.LIB[id];
        h += '<button class="choice" data-a="addEx" data-id="' + id + '"><b>' + esc(lib.n) + '</b></button>';
      });
      return h;
    }
    let h = '<h3>Add exercise</h3>';
    AF.libraryGroups(UI.edit).forEach(g => { h += '<button class="choice" data-a="pickMuscle" data-m="' + esc(g.m) + '"><b>' + esc(g.m) + '</b></button>'; });
    return h;
  }
  function planSwapHTML() {
    ensureEdit();
    const it = UI.edit.items[UI.item];
    if (!it) return '';
    let h = '<h3>Swap</h3>';
    AF.alternatives(it.id, UI.edit, PE).forEach(id => {
      const lib = AF.LIB[id];
      h += '<button class="choice" data-a="swapPlan" data-id="' + id + '"><b>' + esc(lib.n) + '</b></button>';
    });
    return h;
  }
  function pastHTML() {
    const k = UI.editDate;
    const day = AF.dayFor(PE, k);
    let h = '<p class="muted">' + esc(AF.fmtLong(k)) + '</p><h3>' + esc(sessionTitle(k, day)) + '</h3>';
    h += checksCard(k);
    logsOn(k).forEach(w => {
      h += '<button class="choice" data-a="openSession" data-id="' + esc(w.id) + '"><b>' + esc(w.title || 'Session') + '</b><small>View, edit, or delete</small></button>';
    });
    h += '<button class="go" data-a="startPast">Start ' + esc(sessionTitle(k, day)) + '</button>';
    h += '<button class="go alt" data-a="logPast">Log activity</button>';
    return h;
  }

  function freshItem(id, prev) {
    const lib = AF.resolveEx(id, PE);
    const mode = lib.mode || 'sets';
    const prevMode = prev ? (prev.mode || 'sets') : mode;
    const same = !!(prev && prevMode === mode);
    const sets = same ? (prev.planned || (prev.sets && prev.sets.length) || 3) : (mode === 'hold' ? 2 : mode === 'check' || mode === 'min' ? 1 : 3);
    const lo = same ? exLo(prev) : (mode === 'hold' ? 20 : mode === 'side' ? 6 : 8);
    const hi = same ? exHi(prev) : lo;
    const item = { id: id, sets: sets, lo: lo, hi: hi, mode: mode, w: null };
    if (lib.side) item.side = lib.side;
    return item;
  }
  function applySwap(id) {
    const e = S.active && S.active.exercises[UI.swapEi];
    if (!e) return;
    const from = exId(e);
    const fresh = buildEx(freshItem(id, e));
    S.active.exercises[UI.swapEi] = fresh;
    if (UI.swapAlways) rememberSwap(from, id, S.active.code);
    saveStore();
    UI.mode = null;
    render();
    toast(UI.swapAlways ? 'Swapped from now on' : 'Swapped for today');
  }
  function rememberSwap(fromId, toId, code) {
    function patch(day) {
      if (!day || !Array.isArray(day.items)) return day;
      if (code && day.code && day.code !== code) return day;
      let hit = false;
      const items = day.items.map(it => {
        if (hit || it.id !== fromId) return it;
        hit = true;
        const lib = AF.resolveEx(toId, PE);
        return Object.assign({}, it, { id: toId, mode: lib.mode || 'sets', side: lib.side || undefined });
      });
      return hit ? Object.assign({}, day, { items: items }) : day;
    }
    if (PE.fit && Array.isArray(PE.fit.template)) PE.fit.template = PE.fit.template.map(patch);
    Object.keys((PE.fit && PE.fit.weeks) || {}).forEach(ws => {
      Object.keys(PE.fit.weeks[ws] || {}).forEach(i => { PE.fit.weeks[ws][i] = patch(PE.fit.weeks[ws][i]); });
    });
    savePlan();
  }
  function commitDay() {
    if (UI.editTemplate) AF.setTemplateDay(PE, UI.editDate, UI.edit);
    else AF.setDay(PE, UI.editDate, UI.edit);
    savePlan();
  }

  function snapshot() { return { af: 1, tab: UI.tab, logging: !!UI.logging, mode: UI.mode || null, logDate: UI.logDate || null }; }
  function goBack() {
    if (history.state && history.state.af) history.back();
    else {
      if (UI.logging) { readLogInputs(); saveStore(); }
      UI.mode = null; UI.logging = false; render();
    }
  }
  const actions = {
    tab(el) {
      if (UI.logging) { readLogInputs(); saveStore(); }
      UI.logging = false;
      UI.mode = null;
      if (el.dataset.tab === 'today') UI.logDate = null;
      UI.tab = el.dataset.tab;
      if (!navApplying) history.pushState(snapshot(), '');
      render();
    },
    start() { startDay(viewDate(), AF.dayFor(PE, viewDate())); },
    resume() { if (S.active) openLog(); },
    navBack() { goBack(); },
    finish() { finish(); },
    check3(el) {
      const k = el.dataset.date || viewDate();
      const id = el.dataset.id;
      if (!S.checks || typeof S.checks !== 'object') S.checks = {};
      S.checks[k] = S.checks[k] || {};
      S.checks[k][id] = !checkOn(k, id);
      saveStore();
      haptic(10);
      render();
    },
    pickDate() { UI.dateCursor = viewDate(); openMode('dates'); },
    dateNav(el) {
      const d = AF.pkey(UI.dateCursor || viewDate());
      d.setMonth(d.getMonth() + (+el.dataset.n));
      UI.dateCursor = AF.dkey(d);
      paintSheet();
    },
    setDate(el) {
      const k = el.dataset.date;
      if (!k || k > AF.today()) return;
      UI.logDate = k === AF.today() ? null : k;
      UI.mode = null;
      UI.tab = 'today';
      render();
    },
    different() { openMode('different'); },
    logSheet() { openActive(viewDate(), null); },
    logWalk() {
      const meta = AF.ohioMeta(viewDate());
      openActive(viewDate(), 'walk', meta && meta.walkMin);
    },
    pickAct(el) {
      UI.actMin = (document.getElementById('actMin') || {}).value || '';
      UI.actNote = (document.getElementById('actNote') || {}).value || '';
      UI.act = el.dataset.act;
      paintSheet();
    },
    logActive() { logActive(); },
    startCode(el) {
      UI.mode = null;
      hideSheet();
      const d = dayByCode(el.dataset.code);
      if (d) startDay(viewDate(), d);
    },
    openSplit(el) {
      const i = templateIndex(el.dataset.code);
      let k = AF.addDays(AF.weekStart(AF.today()), i < 0 ? 0 : i);
      while (k >= '2026-12-23' && k <= '2026-12-29') k = AF.addDays(k, 7);
      UI.editDate = k;
      UI.editTemplate = true;
      UI.edit = AF.normalizeDay(AF.clone(PE.fit.template[i]), PE);
      openMode('day');
    },
    startEdit() {
      const day = UI.edit;
      const k = UI.editDate;
      UI.mode = null;
      hideSheet();
      startDay(k, day);
    },
    editItem(el) { UI.item = +el.dataset.i; UI.mode = 'item'; paintSheet(); },
    step(el) {
      const it = UI.edit.items[UI.item];
      const key = el.dataset.key;
      it[key] = Math.max(1, (+it[key] || 1) + (+el.dataset.by));
      if (key === 'sets') it.sets = Math.min(10, it.sets);
      if (key === 'lo') it.hi = Math.max(it.hi || it.lo, it.lo);
      commitDay();
      paintSheet();
    },
    openAdd() { UI.mode = 'add'; UI.pickMuscle = null; paintSheet(); },
    pickMuscle(el) { UI.pickMuscle = el.dataset.m; paintSheet(); },
    addEx(el) {
      const lib = AF.LIB[el.dataset.id];
      UI.edit.items.push(AF.normalizeDay({ items: [freshItem(el.dataset.id)] }, PE).items[0]);
      commitDay();
      UI.mode = 'day';
      paintSheet();
    },
    openSwapPlan() { UI.mode = 'planSwap'; paintSheet(); },
    swapPlan(el) {
      const it = UI.edit.items[UI.item];
      it.id = el.dataset.id;
      const lib = AF.resolveEx(it.id, PE);
      it.mode = lib.mode || 'sets';
      commitDay();
      UI.mode = 'item';
      paintSheet();
    },
    openMove() { UI.mode = 'move'; paintSheet(); },
    scope(el) { UI.every = el.dataset.v === '1'; paintSheet(); },
    doMove(el) {
      UI.editTemplate = false;
      AF.swapDays(PE, UI.editDate, el.dataset.date, !!UI.every);
      savePlan();
      UI.mode = null;
      closeSheet(true);
      render();
      toast('Day moved');
    },
    openSwap(el) { readLogInputs(); UI.swapEi = +el.dataset.ei; UI.swapQ = ''; UI.swapAlways = false; UI.mode = 'swap'; paintSheet(); },
    swapScope(el) { UI.swapAlways = el.dataset.v === '1'; paintSheet(); },
    doSwap(el) { applySwap(el.dataset.id); },
    addDuring() { readLogInputs(); UI.swapQ = ''; UI.mode = 'addlog'; paintSheet(); },
    addDuringEx(el) {
      if (!S.active) return;
      S.active.exercises.push(buildEx(freshItem(el.dataset.id)));
      saveStore();
      UI.mode = null;
      render();
    },
    addCustom() {
      const name = ((document.getElementById('customName') || {}).value || '').trim();
      if (!name) { toast('Name the exercise'); return; }
      const id = 'cx_' + AF.uid();
      if (!PE.customEx || typeof PE.customEx !== 'object') PE.customEx = {};
      const muscle = UI.mode === 'swap' && S.active && S.active.exercises[UI.swapEi] ? (AF.resolveEx(exId(S.active.exercises[UI.swapEi]), PE).m || 'Other') : 'Other';
      PE.customEx[id] = { n: name, m: muscle };
      savePlan();
      if (UI.mode === 'addlog') actions.addDuringEx({ dataset: { id: id } });
      else applySwap(id);
    },
    toggleSet(el) {
      readLogInputs();
      const e = S.active && S.active.exercises[+el.dataset.ei];
      const s = e && e.sets[+el.dataset.si];
      if (!s) return;
      s.done = !s.done;
      if (s.done && exMode(e) !== 'check') {
        if (s.r == null) s.r = exLo(e);
        if (unfinished(S.active)) startRest(e.rest || 90);
        else S.active.restEnd = null;
      }
      haptic(s.done ? 18 : 8);
      saveStore();
      paintLog();
    },
    addSet(el) {
      readLogInputs();
      const e = S.active.exercises[+el.dataset.ei];
      const prev = e.sets[e.sets.length - 1];
      e.sets.push({ w: prev ? prev.w : null, r: exLo(e), done: false });
      saveSoon();
      paintLog();
    },
    restAdj(el) {
      if (!S.active || !S.active.restEnd) return;
      S.active.restEnd += (+el.dataset.v) * 1000;
      S.active.restFired = false;
      saveSoon();
      paintRest();
    },
    restSkip() { if (S.active) { S.active.restEnd = null; saveSoon(); paintRest(); } },
    closeSheet() { goBack(); },
    pickChart(el) { UI.chart = el.dataset.id; render(); },
    openPast(el) {
      const k = el.dataset.date;
      if (!k || k > AF.today()) return;
      UI.editDate = k;
      UI.logDate = k === AF.today() ? null : k;
      openMode('past');
    },
    startPast() {
      const k = UI.editDate;
      UI.logDate = k === AF.today() ? null : k;
      UI.mode = null;
      hideSheet();
      startDay(k, AF.dayFor(PE, k));
    },
    logPast() { openActive(UI.editDate, null); },
    openSession(el) { UI.sessionId = el.dataset.id; UI.mode = 'session'; paintSheet(); },
    editSession() {
      const w = (S.workouts || []).find(x => x.id === UI.sessionId);
      if (!w) return;
      UI.logDate = w.date === AF.today() ? null : w.date;
      if (isActivity(w) && !isLift(w)) {
        UI.editDate = w.date;
        UI.editId = w.id;
        UI.act = w.activity || 'other';
        UI.actMin = w.summary && w.summary.durMin ? String(w.summary.durMin) : '';
        UI.actNote = w.note || '';
        openMode('active');
        return;
      }
      S.workouts = S.workouts.filter(x => x.id !== w.id);
      w.endedAt = null;
      S.active = w;
      saveStore();
      UI.mode = null;
      openLog();
    },
    deleteSession() {
      const w = (S.workouts || []).find(x => x.id === UI.sessionId);
      if (!w || !confirm('Delete this ' + (w.title || 'entry') + '?')) return;
      S.workouts = S.workouts.filter(x => x.id !== w.id);
      saveStore();
      UI.mode = null;
      render();
      toast('Deleted');
    },
  };

  document.body.addEventListener('click', ev => {
    const t = ev.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const fn = actions[t.dataset.a];
    if (fn) fn(t);
  });
  document.body.addEventListener('input', ev => {
    const t = ev.target;
    if (t.dataset.f && S.active) { applyLogInput(t); saveSoon(); }
    if (t.dataset.swapq != null) {
      UI.swapQ = t.value;
      const pos = t.selectionStart;
      paintSheet();
      const again = document.querySelector('[data-swapq]');
      if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (e) {} }
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveStore(); });

  function render() {
    const y = window.scrollY;
    const view = $('#view');
    view.innerHTML = UI.tab === 'train' ? viewTrain() : UI.tab === 'progress' ? viewProgress() : viewToday();
    window.scrollTo(0, UI.tab === view._tab ? y : 0);
    view._tab = UI.tab;
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === UI.tab));
    document.body.classList.toggle('logging', !!UI.logging);
    paintLog();
    if (UI.mode) paintSheet(); else closeSheet(true);
  }

  function boot() {
    const q = new URLSearchParams(location.search).get('date');
    if (q) AF.setToday(q);
    const loaded = AF.load(localStorage);
    S = loaded.S; PE = loaded.PE;
    unit = AF.unitOf(S);
    render();
    if (!history.state || !history.state.af) history.replaceState(snapshot(), '');
    window.addEventListener('popstate', e => {
      if (!e.state || !e.state.af) { history.pushState(snapshot(), ''); return; }
      navApplying = true;
      if (UI.logging && !e.state.logging) { readLogInputs(); saveStore(); }
      UI.tab = e.state.tab || 'today';
      UI.logging = !!e.state.logging;
      UI.mode = e.state.mode || null;
      UI.logDate = e.state.logDate || null;
      render();
      navApplying = false;
    });
    let swipe = null;
    document.addEventListener('touchstart', e => {
      const t = e.touches[0];
      swipe = { x: t.clientX, y: t.clientY, edge: t.clientX < 28, sheet: e.target.closest('.sheet') };
    }, { passive: true });
    document.addEventListener('touchend', e => {
      if (!swipe) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
      const back = swipe.edge && dx > 72 && Math.abs(dx) > Math.abs(dy);
      const down = swipe.sheet && dy > 90 && dy > Math.abs(dx);
      swipe = null;
      if (back || down) goBack();
    }, { passive: true });
    setInterval(tick, 250);
    const nosw = new URLSearchParams(location.search).get('nosw') === '1';
    if ('serviceWorker' in navigator && location.protocol !== 'file:' && !nosw) {
      const had = !!navigator.serviceWorker.controller;
      let once = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (had && !once && !(S && S.active)) { once = true; location.reload(); }
      });
      window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
    }
  }
  boot();
})();
