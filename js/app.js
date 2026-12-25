/* Arnold Fit v3 — phone workout planner. */
'use strict';
(function () {
  const AF = window.AF;
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const UI = { tab: 'today', logging: false, mode: null, editDate: null, edit: null, swapEi: null, summaryId: null, sessionId: null, chart: null };
  let S, PE, unit = 'lb', rest = null, undoId = null, saveTimer = null, audioCtx = null, badStore = false;

  const $ = sel => document.querySelector(sel);
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function firstName() { return ((S.settings && S.settings.name) || 'Christopher').split(/\s+/)[0]; }
  function hello() {
    const h = AF.chicagoHour(new Date());
    if (h < 5) return 'Hey';
    if (h < 12) return 'Morning';
    if (h < 17) return 'Afternoon';
    return 'Evening';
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
  function toast(msg, undo) {
    const el = $('#toast');
    el.innerHTML = '<span>' + esc(msg) + '</span>' + (undo ? '<button data-a="undo">Undo</button>' : '');
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 3400);
  }
  function saveStore() {
    clearTimeout(saveTimer);
    try { localStorage.setItem(AF.STORE_KEY, JSON.stringify(S)); }
    catch (e) { toast('Could not save on this phone'); }
  }
  function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(saveStore, 350); }
  function savePlan() {
    try { PE.updated = Date.now(); localStorage.setItem(AF.PLAN_KEY, JSON.stringify(PE)); }
    catch (e) { toast('Could not save the plan'); }
  }

  function exId(e) { return e.ex || e.id; }
  function exMode(e) { return e.mode || (AF.resolveEx(exId(e), PE).mode) || 'sets'; }
  function exLo(e) { return e.lo != null ? e.lo : (e.reps ? e.reps[0] : 5); }
  function exHi(e) { return e.hi != null ? e.hi : (e.reps ? e.reps[1] : 8); }
  function exName(e) { return e.name || AF.resolveEx(exId(e), PE).n; }
  function loggedOn(k) {
    return (S.workouts || []).filter(w => w && w.date === k && w.endedAt).sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0))[0] || null;
  }
  function progress(w) {
    let t = 0, d = 0;
    (w.exercises || []).forEach(e => (e.sets || []).forEach(s => { t++; if (s.done) d++; }));
    return { t: t, d: d, p: t ? d / t : 0 };
  }

  function viewDate() {
    const t = AF.today();
    return UI.logDate && UI.logDate <= t ? UI.logDate : t;
  }
  function buildEx(it, date) {
    const lib = AF.resolveEx(it.id, PE);
    const last = AF.lastPerf(S.workouts, it.id, date || viewDate());
    const filled = AF.prefill(it, last, unit, PE);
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
      optional: (day.optional || []).map(buildEx),
    };
  }
  function dayByCode(code) {
    const t = (PE.fit.template || []).find(d => d && d.code === code);
    return t ? AF.normalizeDay(AF.clone(t), PE) : null;
  }

  function openLog() {
    const fresh = !UI.logging;
    UI.logging = true;
    UI.tab = 'today';
    if (fresh && !navApplying) history.pushState(snapshot(), '');
    render();
  }
  function startDay(k, day) {
    if (!day || day.kind === 'rest') return;
    if (day.kind === 'active' || day.kind === 'hockey') return openActive(k, day.kind === 'hockey' ? 'hockey' : null);
    if (S.active && S.active.date === k) return openLog();
    if (S.active && !confirm('Discard the open workout and start this one?')) return;
    const doneLift = logsOn(k).find(isLift);
    if (doneLift && day.kind === 'lift' && !confirm('You already logged ' + doneLift.title + '. Start another?')) return;
    S.active = buildWorkout(k, day);
    saveStore();
    haptic(15);
    openLog();
  }
  function startToday() {
    const k = viewDate();
    if (S.active && S.active.date === k) return openLog();
    startDay(k, AF.dayFor(PE, k));
  }
  const ACTS = { hockey: 'Hockey', mtb: 'Mountain bike', walk: 'Walk', run: 'Run', other: 'Other' };
  function openActive(k, preset, mins) {
    UI.editDate = k || viewDate();
    UI.editId = null;
    UI.act = preset || null;
    UI.actMin = mins ? String(mins) : '';
    UI.actDist = '';
    UI.actNote = '';
    openMode('active');
  }
  function logActive() {
    const k = UI.editDate || AF.today();
    const id = UI.act;
    if (!id || !ACTS[id]) { toast('Pick what you did'); return; }
    const minsRaw = (document.getElementById('actMin') || {}).value;
    const distRaw = (document.getElementById('actDist') || {}).value;
    const note = ((document.getElementById('actNote') || {}).value || '').trim();
    const mins = minsRaw == null || String(minsRaw).trim() === '' ? null : Math.round(+minsRaw);
    const dist = distRaw == null || String(distRaw).trim() === '' ? null : +distRaw;
    if (mins != null && !(mins > 0 && mins < 600)) { toast('Check the minutes'); return; }
    if (dist != null && !(dist >= 0 && dist < 200)) { toast('Check the distance'); return; }
    const title = ACTS[id];
    const w = {
      id: UI.editId || AF.uid(), date: k, sessionKey: k + ':ACT-' + id + '-' + (UI.editId || AF.uid()), title: title, kind: 'active', code: 'ACT', place: 'off', activity: id, note: note, dist: dist,
      startedAt: Date.now() - (mins || 0) * 60000, endedAt: Date.now(),
      exercises: mins ? [{ ex: 'act_' + id, name: title, mode: 'min', sets: [{ w: null, r: mins, done: true }], planned: 1 }] : [],
      summary: { durMin: mins || 0, sets: 0 },
    };
    const ix = UI.editId ? S.workouts.findIndex(x => x.id === UI.editId) : -1;
    if (ix >= 0) S.workouts[ix] = w; else { S.workouts.push(w); undoId = w.id; }
    UI.editId = null;
    markWorkout(k);
    UI.mode = null;
    if (!navApplying) history.replaceState(snapshot(), '');
    saveStore();
    haptic([16, 30, 16]);
    render();
    toast(title + ' logged', true);
  }

  function readLogInputs() {
    document.querySelectorAll('#log input[data-f]').forEach(applyLogInput);
  }
  function applyLogInput(t) {
    if (!S.active) return;
    const e = S.active.exercises[+t.dataset.ei];
    const s = e && e.sets[+t.dataset.si];
    if (!s) return;
    if (t.dataset.f === 'w') s.w = AF.wIn(t.value, unit);
    if (t.dataset.f === 'r') s.r = t.value === '' ? null : +t.value;
  }
  function unfinished(w) {
    return (w.exercises || []).some(e => (e.sets || []).some(s => !s.done));
  }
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
    if (rem == null) { host.innerHTML = ''; host.classList.add('off'); return; }
    host.classList.remove('off');
    host.innerHTML = '<div><div class="eyebrow">Rest</div><div class="tm" id="tm">' + (rem > 0 ? AF.fmtTime(Math.ceil(rem)) : 'Go') + '</div></div>'
      + '<button data-a="restAdj" data-v="-15">−15</button><button data-a="restAdj" data-v="15">+15</button><button class="go tiny" data-a="restSkip">Skip</button>';
  }
  function tick() {
    const el = $('#elapsed');
    if (el && S.active) el.textContent = AF.fmtTime((Date.now() - S.active.startedAt) / 1000);
    const rem = restLeft();
    if (rem == null) return;
    const tm = $('#tm');
    if (tm) tm.textContent = rem > 0 ? AF.fmtTime(Math.ceil(rem)) : 'Go';
    const host = $('#rest');
    if (host && !host.querySelector('#tm') && UI.logging) paintRest();
    if (host) host.classList.toggle('go-now', rem <= 0);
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

  function finish() {
    readLogInputs();
    const w = S.active;
    if (!w) return;
    const any = (w.exercises || []).some(e => (e.sets || []).some(s => s.done));
    if (!any && !confirm('Nothing checked yet. Finish anyway?')) return;
    w.endedAt = Date.now();
    const sets = (w.exercises || []).reduce((n, e) => n + (e.sets || []).filter(s => s.done).length, 0);
    const mins = Math.round((w.endedAt - w.startedAt) / 60000);
    const vol = volumeOf(w);
    const prs = prsOf(w);
    w.summary = { durMin: mins > 0 ? mins : 0, sets: sets, volume: vol, prs: prs };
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
  function isLift(w) {
    if (!w || !w.endedAt) return false;
    if (w.kind === 'active' || w.kind === 'hockey' || w.kind === 'cardio') return false;
    return w.kind === 'lift' || w.place === 'crunch' || (w.exercises || []).some(e => (e.sets || []).some(s => s.done && (s.w || s.r)));
  }
  function isActivity(w) {
    return !!(w && w.endedAt && (w.kind === 'active' || w.kind === 'hockey' || w.kind === 'cardio'));
  }
  function logsOn(k) {
    return (S.workouts || []).filter(w => w && w.date === k && w.endedAt).sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0));
  }
  function hintsFor(w) {
    const out = [];
    (w.exercises || []).forEach(e => {
      if (exMode(e) !== 'sets') return;
      const item = { id: exId(e), sets: e.planned || (e.sets || []).filter(s => s.done).length, lo: exLo(e), hi: exHi(e), mode: 'sets' };
      const sug = AF.suggest(item, { date: w.date, end: w.endedAt, sets: (e.sets || []).filter(s => s.done) }, unit, PE);
      if (sug) out.push(exName(e) + ': ' + sug.text);
    });
    return out;
  }

  function crunchCard(k) {
    const n = AF.crunchSet(S, AF.weekStart(k)).size;
    const goal = AF.CRUNCH_GOAL;
    const pips = Array.from({ length: goal }, (_, i) => '<i class="' + (i < n ? 'on' : '') + '"></i>').join('');
    const line = n >= goal ? 'Week made.' : n ? n + ' down, ' + (goal - n) + ' to go.' : 'Four gym days. Sunday is separate.';
    const counted = AF.crunchSet(S, AF.weekStart(k)).has(k);
    return '<section class="card crunch"><div class="row"><h3>Crunch</h3><b>' + n + ' of ' + goal + '</b></div><div class="pips" aria-label="' + n + ' of ' + goal + ' Crunch visits">' + pips + '</div><p>' + line + (counted ? '' : ' <button class="inline" data-a="crunchVisit">I went</button>') + '</p></section>';
  }
  function recoveryCard(k) {
    const rows = AF.recoveryMap(liveList(), k, PE);
    const body = rows.length
      ? '<div class="chips">' + rows.map(r => '<span class="chip ago' + Math.min(r.ago, 4) + '">' + esc(r.m) + '<small>' + (r.ago === 0 ? 'today' : r.ago + 'd') + '</small></span>').join('') + '</div>'
      : '<p>Nothing in the last few days. You are fresh.</p>';
    return '<section class="card"><h3>Recovery</h3>' + body + '</section>';
  }
  function liveList() {
    const list = (S.workouts || []).slice();
    if (S.active && (S.active.exercises || []).some(e => (e.sets || []).some(s => s.done))) list.push(Object.assign({}, S.active, { endedAt: Date.now() }));
    return list;
  }

  function hero(k) {
    const day = AF.dayFor(PE, k);
    const done = loggedOn(k);
    const active = S.active && S.active.date === k;
    if (done && !active) {
      const sm = done.summary || {};
      const meta = [done.title, sm.durMin ? sm.durMin + ' min' : '', sm.sets ? sm.sets + ' sets' : ''].filter(Boolean).join(' · ');
      const line = AF.loggedLine(done, unit, PE);
      return '<section class="hero ' + esc(done.kind || day.kind) + ' done"><div class="eyebrow">Done</div><h2>' + esc(done.title || day.title) + '</h2><p class="lede">' + esc(meta) + '</p>' + (line ? '<p class="did">' + esc(line) + '</p>' : '') + '</section>';
    }
    const kind = day.kind;
    let list = '';
    if (day.items && day.items.length) {
      list = '<ul class="planlist">' + day.items.map(it => {
        const lib = AF.resolveEx(it.id, PE);
        return '<li><span>' + esc(lib.n) + '</span><b>' + esc(AF.prescript(it, unit, PE)) + '</b></li>';
      }).join('') + '</ul>';
    }
    const kicker = active ? 'In progress' : 'Today';
    const mover = '<button class="move-today" data-a="moveTomorrow">Move to tomorrow</button>';
    if (kind === 'active' && !done) {
      list = '<div class="acts">' + Object.keys(ACTS).map(id => '<button class="act" data-a="openActive" data-act="' + id + '">' + ACTS[id] + '</button>').join('') + '</div>';
    }
    return '<section class="hero ' + esc(kind) + '"><div class="eyebrow">' + kicker + '</div><h2>' + esc(day.title) + '</h2>'
      + (day.note ? '<p class="lede">' + esc(day.note) + '</p>' : '') + mover + list
      + (kind === 'rest' ? '<button class="texty" data-a="trainAnyway">Train anyway</button>' : '')
      + '</section>';
  }
  function dock() { return ''; }

  const CHECK3 = [{ id: 'steps', label: '10k steps' }, { id: 'workout', label: 'Workout' }, { id: 'bible', label: 'Bible' }];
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
  function scoreCard(k) {
    const score = dayScore(k);
    const roll = rollStats(AF.today());
    const won = score === 100;
    return '<section class="score s' + score + '" aria-label="Daily score ' + score + ' of 100">'
      + '<div class="sky" aria-hidden="true"><i class="star a"></i><i class="star b"></i><i class="star c"></i><i class="star d"></i><i class="sun"></i><i class="horizon"></i></div>'
      + '<div class="scoretop"><div><b>' + score + '</b><span>of 100</span></div>' + (won ? '<em>100 · Day Won</em>' : '<em>' + checkCount(k) + ' of 3</em>') + '</div>'
      + '<div class="rolls"><span><b>' + roll.d7 + '</b>7-day avg</span><span><b>' + roll.d30 + '</b>30-day avg</span><span><b>' + roll.won + '</b>days won</span></div>'
      + '</section>';
  }
  function markWorkout(k) {
    if (!k) return;
    if (!S.checks || typeof S.checks !== 'object') S.checks = {};
    S.checks[k] = S.checks[k] || {};
    S.checks[k].workout = true;
  }
  function checkLabel(k, x) {
    if (x.id !== 'bible') return esc(x.label);
    const reading = AF.bibleReading(k);
    return 'Bible' + (reading ? '<small>' + esc(reading) + '</small>' : '');
  }
  function checkCard(k) {
    const n = checkCount(k);
    return '<section class="card" id="check3"><div class="row"><h3>Checklist</h3><b>' + n + '/3</b></div><div class="habitlist">'
      + CHECK3.map(x => '<button class="habit ' + (checkOn(k, x.id) ? 'on' : '') + '" data-a="check3" data-id="' + x.id + '" data-date="' + k + '" aria-pressed="' + (checkOn(k, x.id) ? 'true' : 'false') + '"><span class="chk ' + (checkOn(k, x.id) ? 'on' : '') + '">' + CHECK + '</span><span class="grow">' + checkLabel(k, x) + '</span></button>').join('')
      + '</div></section>';
  }
  function ohioChecks(k) {
    return '<div class="ticks">' + CHECK3.map(x => '<button class="tickbox ' + (checkOn(k, x.id) ? 'on' : '') + '" data-a="check3" data-id="' + x.id + '" data-date="' + k + '" aria-pressed="' + (checkOn(k, x.id) ? 'true' : 'false') + '"><span class="chk ' + (checkOn(k, x.id) ? 'on' : '') + '">' + CHECK + '</span>' + esc(x.id === 'steps' ? '10k steps' : x.label) + '</button>').join('') + '</div>';
  }
  function ohioDayCard(k) {
    const day = AF.dayFor(PE, k);
    const reading = AF.bibleReading(k);
    const work = day.kind === 'active' ? (day.note || day.title) : (day.items[0] ? AF.resolveEx(day.items[0].id, PE).n + (day.items.length > 1 ? ' · ' + (day.items.length - 1) + ' more' : '') : day.title);
    return '<article class="card oday"><button class="odayhead" data-a="openDay" data-date="' + k + '"><span class="datebox"><b>' + AF.DOW[AF.dowMon(k)] + '</b><span>' + AF.pkey(k).getDate() + '</span></span><span class="grow"><b>' + esc(day.title) + '</b><small>' + esc(work) + '</small></span><span class="chev">›</span></button>'
      + (reading ? '<p class="read">' + esc(reading) + '</p>' : '')
      + ohioChecks(k) + '</article>';
  }
  function viewToday() {
    const real = AF.today();
    const k = viewDate();
    const day = AF.dayFor(PE, k);
    const activeHere = S.active && S.active.date === k;
    const other = S.active && !activeHere;
    const chip = k === real ? 'Today' : AF.fmtLong(k);
    let h = '<header class="top"><div><p class="kicker">' + esc(AF.fmtLong(k)) + '</p><h1>' + esc(day.title) + '</h1></div><button class="datechip" data-a="pickDate">' + esc(chip) + '</button></header>';
    h += scoreCard(k);
    if (k !== real) h += '<p class="lede" style="margin:-6px 2px 12px">Logging a past day. No future dates.</p>';
    if (badStore) h += '<div class="banner">Saved data could not be read. A copy is still on this phone.</div>';
    if (AF.ohioBanner(k)) h += ohioGoals(k);
    else h += '<p class="gympill">' + gymLifts(k) + ' / 4 gym lifts</p>';
    if (day.note) h += '<p class="lede" style="margin:0 2px 12px">' + esc(day.note) + '</p>';
    if (other) h += '<button class="banner tap" data-a="resume">' + esc(S.active.title) + ' is still open · Resume</button>';
    h += planList(day.items);
    h += checkCard(k);
    const ohio = AF.ohioMeta(k);
    const walkDay = !!(ohio && ohio.walk);
    const startLabel = activeHere ? 'Resume workout' : walkDay ? 'Log Walk' : (day.kind === 'rest' ? 'Start an empty workout' : day.kind === 'active' ? 'Log an activity' : 'Start ' + day.title);
    const startAct = activeHere ? 'resume' : walkDay ? 'logWalk' : (day.kind === 'rest' ? 'startEmpty' : 'start');
    h += '<div class="actions">';
    h += '<button class="go" data-a="' + startAct + '">' + esc(startLabel) + '</button>';
    h += '<button class="go alt" data-a="different">Do a different day</button>';
    h += '<button class="go alt" data-a="logSheet">Log an activity</button>';
    h += '</div>';
    if (k === real) h += '<button class="move-today" data-a="moveTomorrow">Move to tomorrow</button>';
    const logs = logsOn(k);
    if (logs.length) {
      h += '<h2>Logged today</h2><div class="stack">';
      logs.forEach(w => {
        const bits = [w.summary && w.summary.durMin ? w.summary.durMin + ' min' : '', w.dist ? w.dist + ' mi' : '', w.note || '', AF.loggedLine(w, unit, PE)].filter(Boolean);
        h += '<button class="dayrow" data-a="openSession" data-id="' + esc(w.id) + '"><span class="grow"><b>' + esc(w.title || 'Session') + '</b><small>' + esc(bits.join(' · ')) + '</small></span><span class="chev">Edit</span></button>';
      });
      h += '</div>';
    }
    return h;
  }
  function habitsCard(k) {
    const hs = (S.settings && S.settings.habits) || [];
    if (!hs.length) return '';
    const log = (S.habitLog && S.habitLog[k]) || {};
    const done = hs.filter(h => log[h.id]).length;
    return '<section class="card" id="habits"><div class="row"><h3>Habits</h3><b>' + done + '/' + hs.length + '</b></div><div class="habitlist">'
      + hs.map(h => '<button class="habit ' + (log[h.id] ? 'on' : '') + '" data-a="habit" data-id="' + esc(h.id) + '" aria-pressed="' + (log[h.id] ? 'true' : 'false') + '"><span class="chk ' + (log[h.id] ? 'on' : '') + '" aria-hidden="true">' + CHECK + '</span><span class="grow">' + (h.ic ? esc(h.ic) + ' ' : '') + esc(h.label) + '</span></button>').join('')
      + '</div></section>';
  }
  function recoveryStrip(k) {
    const rows = AF.recoveryMap(liveList(), k, PE);
    if (!rows.length) return '<p class="recover-line">Recovery · all fresh</p>';
    return '<div class="recover-line"><span>Recovery</span>' + rows.map(r => '<span class="chip ago' + Math.min(r.ago, 4) + '">' + esc(r.m) + '<small>' + (r.ago === 0 ? 'today' : r.ago + 'd') + '</small></span>').join('') + '</div>';
  }

  function ohioLifts() {
    return (S.workouts || []).filter(w => w && w.endedAt && w.date >= '2026-12-23' && w.date <= '2026-12-29' && isLift(w)).length;
  }
  function gymLifts(k) { return AF.crunchSet(S, AF.weekStart(k)).size; }
  function ohioGoals(k) {
    const open = UI.ohioOpen === true;
    const n = ohioLifts();
    let h = '<section class="card ohio"><button class="ohiohead" data-a="toggleOhio" aria-expanded="' + (open ? 'true' : 'false') + '"><span class="grow"><b>Ohio Week · Dec 23–29</b><small>' + (open ? 'Hide goals' : 'Show goals') + '</small></span><span class="pill">' + n + ' / 3 gym lifts</span></button>';
    if (open) {
      h += '<ul><li>Gym days: Sat 26 Push · Sun 27 Pull · Mon 28 Legs</li><li>Steps: 10k/day (grandma\'s basement treadmill)</li><li>Food: Protein first · eat off a plate (no grazing) · 15–20 min walk after big meals</li></ul>';
    }
    return h + '</section>';
  }
  function nextWeekday(start, dow) {
    let k = start;
    while (AF.dowMon(k) !== dow) k = AF.addDays(k, 1);
    return k;
  }
  function splitRow(dow) {
    const k = nextWeekday('2026-12-30', dow);
    const day = AF.dayFor(PE, k);
    const sub = day.items[0] ? AF.resolveEx(day.items[0].id, PE).n + (day.items.length > 1 ? ' · ' + (day.items.length - 1) + ' more' : '') : (day.note || 'Open');
    return '<div class="dayline"><button class="dayrow" data-a="openDay" data-date="' + k + '"><span class="datebox"><b>' + AF.DOW[dow] + '</b><span>' + AF.pkey(k).getDate() + '</span></span><span class="grow"><b>' + esc(day.title) + '</b><small>' + esc(sub) + '</small></span><span class="chev">›</span></button></div>';
  }
  function viewPlan() {
    const k = AF.today(), ws = AF.weekStart(k);
    let h = '<header class="top"><div><p class="kicker">Plan</p><h1>' + esc(AF.fmtRange(ws)) + '</h1></div></header>';
    if (AF.ohioBanner(k)) {
      h += ohioGoals(k);
      h += '<h2>Ohio Week (Dec 23–29)</h2><div class="stack">';
      for (let d = '2026-12-23'; d <= '2026-12-29'; d = AF.addDays(d, 1)) h += ohioDayCard(d);
      h += '</div>';
      h += '<h2>Regular Weekly Split · resumes Dec 30</h2><div class="stack">';
      for (let i = 0; i < 7; i++) h += splitRow(i);
      h += '</div>';
      h += '<p class="fine">Edits stay on this phone. History is never rewritten.</p>';
      return h;
    }
    h += '<h2>This week</h2><div class="stack">';
    for (let i = 0; i < 7; i++) h += dayRow(AF.addDays(ws, i), true);
    h += '</div>';
    for (let n = 1; n <= 4; n++) {
      const w0 = AF.addDays(ws, n * 7);
      h += '<h2>' + esc(AF.fmtRange(w0)) + '</h2><div class="stack compact">';
      for (let i = 0; i < 7; i++) h += dayRow(AF.addDays(w0, i), false);
      h += '</div>';
    }
    h += '<p class="fine">Edits stay on this phone. History is never rewritten.</p>';
    return h;
  }
  function dayRow(k, big, fixed) {
    const day = AF.dayFor(PE, k);
    const done = loggedOn(k);
    const now = k === AF.today();
    const active = S.active && S.active.date === k;
    const sub = active ? 'In progress' : done ? 'Logged · ' + (done.title || day.title) : (day.items[0] ? AF.resolveEx(day.items[0].id, PE).n + (day.items.length > 1 ? ' · ' + (day.items.length - 1) + ' more' : '') : (day.note || 'Open'));
    return '<div class="dayline"><button class="dayrow ' + (now ? 'now' : '') + (done ? ' did' : '') + '" data-a="openDay" data-date="' + k + '"><span class="datebox"><b>' + AF.DOW[AF.dowMon(k)] + '</b><span>' + AF.pkey(k).getDate() + '</span></span><span class="grow"><b>' + esc(day.title) + '</b><small>' + esc(sub) + '</small></span>' + (done ? '<span class="tick">' + CHECK + '</span>' : '<span class="chev">›</span>') + '</button>' + (fixed ? '' : '<button class="movebtn" data-a="openMoveDay" data-date="' + k + '" aria-label="Move ' + AF.DOW[AF.dowMon(k)] + '">Move</button>') + '</div>';
  }

  function exerciseOptions() {
    const ids = [];
    const seen = {};
    (S.workouts || []).forEach(w => {
      if (!w.endedAt) return;
      (w.exercises || []).forEach(e => {
        const id = exId(e);
        if (!id || seen[id] || String(id).indexOf('act_') === 0) return;
        const mode = e.mode || 'sets';
        if (mode !== 'sets' && mode !== 'side') return;
        if (!(e.sets || []).some(s => s && s.done && s.w)) return;
        seen[id] = w.date;
      });
    });
    return Object.keys(seen).sort((a, b) => seen[a] < seen[b] ? 1 : seen[a] > seen[b] ? -1 : a.localeCompare(b));
  }
  function chartSVG(pts, mode) {
    const W = 320, H = 168, L = 36, R = 12, T = 18, B = 28;
    const ys = pts.map(p => mode === 'w' ? +p.w : +p.r);
    const xs = pts.map(p => +AF.pkey(p.date));
    const minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
    let minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    if (minY === maxY) { minY -= mode === 'w' ? 5 : 1; maxY += mode === 'w' ? 5 : 1; }
    const y0 = minY - (maxY - minY) * 0.18, y1 = maxY + (maxY - minY) * 0.22;
    const X = t => L + (maxX === minX ? (W - L - R) / 2 : (t - minX) / (maxX - minX) * (W - L - R));
    const Y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + X(xs[i]).toFixed(1) + ',' + Y(ys[i]).toFixed(1)).join(' ');
    const dots = pts.map((p, i) => '<circle cx="' + X(xs[i]).toFixed(1) + '" cy="' + Y(ys[i]).toFixed(1) + '" r="5"><title>' + esc(AF.fmtMon(p.date)) + ' · ' + esc(mode === 'w' ? AF.wOut(p.w, unit) + ' ' + AF.unitLabel(unit) : p.r + ' reps') + '</title></circle>').join('');
    const yTop = mode === 'w' ? AF.wOut(maxY, unit) : String(maxY);
    const yBot = mode === 'w' ? AF.wOut(minY, unit) : String(minY);
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Top ' + (mode === 'w' ? 'weight' : 'reps') + ' over time"><text class="yl" x="2" y="' + (Y(y1) + 4) + '">' + esc(yTop) + '</text><text class="yl" x="2" y="' + Y(y0) + '">' + esc(yBot) + '</text><path d="' + d + '"/><g>' + dots + '</g><text class="xl" x="' + L + '" y="' + (H - 6) + '">' + esc(AF.fmtMon(pts[0].date)) + '</text><text class="xl" x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end">' + esc(AF.fmtMon(pts[pts.length - 1].date)) + '</text></svg>';
  }
  function viewHistory() {
    const k = AF.today();
    const ws = AF.weekStart(k);
    const we = AF.addDays(ws, 6);
    const weekLogs = (S.workouts || []).filter(w => w.endedAt && w.date >= ws && w.date <= we);
    const lifts = weekLogs.filter(isLift).length;
    const acts = weekLogs.filter(isActivity).length;
    const ids = exerciseOptions();
    if (!UI.chart || ids.indexOf(UI.chart) < 0) UI.chart = ids[0] || null;
    const roll = rollStats(k);
    let h = '<header class="top"><div><p class="kicker">History</p><h1>' + esc(AF.fmtRange(ws)) + '</h1></div></header>';
    h += '<section class="card rolls historyrolls"><span><b>' + roll.d7 + '</b>7-day avg</span><span><b>' + roll.d30 + '</b>30-day avg</span><span><b>' + roll.won + '</b>days won</span></section>';
    h += '<section class="card weekstat"><div><b>' + lifts + '</b><span>of 4 lifts</span></div><div><b>' + acts + '</b><span>activities</span></div></section>';
    h += monthCal(k);
    if (ids.length) {
      const id = UI.chart, pts = AF.topSeries(S.workouts, id), mode = AF.chartValue(pts);
      const lib = AF.resolveEx(id, PE);
      const best = pts.filter(p => p.w > 0).reduce((a, p) => Math.max(a, p.w), 0);
      h += '<section class="card chartcard"><div class="chips scroll">' + ids.map(x => '<button data-a="pickChart" data-id="' + esc(x) + '" class="' + (x === id ? 'on' : '') + '">' + esc(AF.resolveEx(x, PE).n) + '</button>').join('') + '</div>';
      h += '<h2>' + esc(lib.n) + '</h2><p class="fine">' + (best ? 'Best ' + AF.wOut(best, unit) + ' ' + AF.unitLabel(unit) + ' · ' : '') + (mode === 'r' ? 'Top reps.' : 'Top weight.') + '</p>';
      h += pts.length && mode ? chartSVG(pts, mode) : '<p>No numbers yet.</p>';
      h += '</section>';
    } else h += '<section class="card empty"><h2>No workouts yet</h2><p>Finish one and the chart starts here.</p></section>';
    const recent = (S.workouts || []).filter(w => w.endedAt).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.endedAt || 0) - (a.endedAt || 0)).slice(0, 12);
    if (recent.length) {
      h += '<h2>Sessions</h2><div class="stack">';
      recent.forEach(w => {
        const line = [w.summary && w.summary.durMin ? w.summary.durMin + ' min' : '', w.dist ? w.dist + ' mi' : '', AF.loggedLine(w, unit, PE) || w.note || 'Logged'].filter(Boolean).join(' · ');
        h += '<button class="dayrow" data-a="openSession" data-id="' + esc(w.id) + '"><span class="datebox"><b>' + AF.DOW[AF.dowMon(w.date)] + '</b><span>' + AF.pkey(w.date).getDate() + '</span></span><span class="grow"><b>' + esc(w.title || 'Session') + '</b><small>' + esc(line) + '</small></span><span class="chev">›</span></button>';
      });
      h += '</div>';
    }
    return h;
  }
  function monthCal(k) {
    const d = AF.pkey(k);
    const y = d.getFullYear(), m = d.getMonth(), days = new Date(y, m + 1, 0).getDate();
    const start = (new Date(y, m, 1).getDay() + 6) % 7;
    const have = {};
    (S.workouts || []).forEach(w => { if (w.endedAt) have[w.date] = (have[w.date] || 0) + 1; });
    let cells = '';
    for (let i = 0; i < start; i++) cells += '<i></i>';
    for (let day = 1; day <= days; day++) {
      const key = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      const future = key > AF.today();
      const n = checkCount(key);
      cells += '<button class="cal ' + (key === k ? 'now' : '') + (have[key] ? ' hit' : '') + (future ? ' future' : '') + ' c' + n + (n === 3 ? ' won' : '') + '" data-a="calDay" data-date="' + key + '"' + (future ? ' disabled' : '') + '><span>' + day + '</span><i></i></button>';
    }
    return '<section class="card calcard"><div class="cals">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => '<b>' + x + '</b>').join('') + cells + '</div></section>';
  }

  function render() {
    const y = window.scrollY;
    const view = $('#view');
    view.innerHTML = UI.tab === 'plan' ? viewPlan() : UI.tab === 'history' ? viewHistory() : viewToday();
    window.scrollTo(0, UI.tab === view._tab ? y : 0);
    view._tab = UI.tab;
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === UI.tab));
    const dockEl = $('#dock');
    const html = dock();
    dockEl.innerHTML = html ? '<div class="in">' + html + '</div>' : '';
    dockEl.classList.toggle('hidden', !html);
    document.body.classList.toggle('has-dock', !!html && !UI.logging);
    document.body.classList.toggle('logging', !!UI.logging);
    paintLog();
    if (UI.mode) paintSheet(); else closeSheet(true);
  }

  function paintLog() {
    const log = $('#log');
    if (!UI.logging || !S.active) {
      log.classList.add('hidden');
      log.innerHTML = '';
      return;
    }
    const sc = log.querySelector('.logscroll');
    const y = sc ? sc.scrollTop : 0;
    const w = S.active;
    const pr = progress(w);
    let body = '<header class="loghead"><button class="back" data-a="navBack">‹ Back</button><div class="grow"><div class="logtitle">' + esc(w.title) + '</div><div class="logmeta"><span id="elapsed">' + AF.fmtTime((Date.now() - w.startedAt) / 1000) + '</span> · ' + pr.d + '/' + pr.t + ' sets' + (w.date && w.date !== AF.today() ? ' · ' + esc(AF.fmtMon(w.date)) : '') + '</div></div><button class="icon" data-a="discard" aria-label="Discard workout"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></header>';
    body += '<div class="bar"><i style="width:' + (pr.p * 100) + '%"></i></div>';
    if (w.note) body += '<p class="lognote">' + esc(w.note) + '</p>';
    (w.exercises || []).forEach((e, ei) => { body += exerciseCard(e, ei); });
    body += '<button class="addset wide" data-a="addDuring">Add exercise</button>';
    if (w.optional && w.optional.length) body += '<button class="addset wide" data-a="addOptional">Add optional arms</button>';
    log.classList.remove('hidden');
    log.innerHTML = '<div class="logscroll">' + body + '</div><div class="logdock"><div id="rest" class="rest off"></div><button class="go" data-a="finish">Finish workout</button></div>';
    const sc2 = log.querySelector('.logscroll');
    if (sc2) sc2.scrollTop = y;
    paintRest();
  }
  function restText(lib) {
    if (!lib || !lib.rest) return '';
    if (lib.restNote) return lib.restNote;
    if (lib.rest % 60 === 0) return (lib.rest / 60) + ' min';
    return lib.rest + 's';
  }
  function planList(items) {
    if (!items || !items.length) return '';
    let prev = '';
    const rows = [];
    items.forEach(it => {
      const lib = AF.resolveEx(it.id, PE);
      const section = it.section || '';
      if (section && section !== prev) rows.push('<li class="section"><span>' + esc(section) + '</span>' + (it.sectionNote ? '<small>' + esc(it.sectionNote) + '</small>' : '') + '</li>');
      prev = section;
      const cue = lib.cue || '';
      const rest = restText(lib);
      rows.push('<li><span class="grow"><span class="nm">' + esc(lib.n) + '</span>' + (cue ? '<small>' + esc(cue) + '</small>' : '') + '</span><span class="rx"><b>' + esc(AF.prescript(it, unit, PE)) + '</b>' + (rest ? '<small>' + esc(rest) + '</small>' : '') + '</span></li>');
    });
    return '<ul class="planlist card" style="padding:4px 16px 8px">' + rows.join('') + '</ul>';
  }
  function repHead(mode, e, lib) {
    if (mode === 'hold') return 'Sec';
    if (mode === 'dist') return (lib.unit || 'yd');
    if (mode === 'side') return 'Reps';
    return 'Reps';
  }
  function exerciseCard(e, ei) {
    const mode = exMode(e);
    const lib = AF.resolveEx(exId(e), PE);
    const last = AF.lastPerf(S.workouts, exId(e), S.active && S.active.date);
    const all = (e.sets || []).length && (e.sets || []).every(s => s.done);
    const rx = AF.prescript({ id: exId(e), sets: e.planned || (e.sets || []).length, lo: exLo(e), hi: exHi(e), mode: mode, side: e.side || lib.side || '', dose: e.dose || lib.dose || '' }, unit, PE);
    const counted = mode === 'sets' || mode === 'side' || mode === 'hold' || mode === 'dist';
    const showWeight = (mode === 'sets' || mode === 'side') && !lib.nowt;
    const doseLine = mode === 'check' && rx && rx !== 'Tap when done' ? ' · ' + rx : '';
    let h = '<article class="ex ' + (all ? 'all' : '') + '" id="ex-' + ei + '"><div class="exhead"><div class="grow"><h3>' + esc(exName(e)) + '</h3><p>' + esc(lib.m || e.muscle || '') + (counted ? ' · ' + rx : doseLine || (mode === 'min' ? ' · minutes' : '')) + '</p></div>';
    if (counted) h += '<button class="swap" data-a="openSwap" data-ei="' + ei + '">Swap</button>';
    h += '</div>';
    const line = AF.lastLine(last, mode, unit);
    if (line) h += '<p class="last">' + esc(line) + '</p>';
    else if (e.cue || lib.cue) h += '<p class="cue">' + esc(e.cue || lib.cue) + '</p>';
    if (e.sug && e.sug.text) h += '<p class="sug">' + esc(e.sug.text) + '</p>';
    if (mode === 'check') {
      const on = e.sets[0] && e.sets[0].done;
      h += '<button class="checkbig ' + (on ? 'on' : '') + '" data-a="toggleSet" data-ei="' + ei + '" data-si="0">' + (on ? CHECK + ' Done' : 'Mark done') + '</button>';
    } else if (mode === 'min') {
      const s = e.sets[0] || { r: '', done: false };
      h += '<div class="setgrid one"><input inputmode="numeric" data-f="r" data-ei="' + ei + '" data-si="0" value="' + (s.r == null ? '' : esc(s.r)) + '" aria-label="Minutes"><button class="chk ' + (s.done ? 'on' : '') + '" data-a="toggleSet" data-ei="' + ei + '" data-si="0" aria-label="Complete">' + CHECK + '</button></div>';
    } else {
      const head = showWeight
        ? '<span></span><span>' + AF.unitLabel(unit) + '</span><span>' + repHead(mode, e, lib) + '</span><span></span>'
        : '<span></span><span>' + repHead(mode, e, lib) + '</span><span></span>';
      h += '<div class="setgrid head' + (showWeight ? '' : ' nowt') + '">' + head + '</div>';
      (e.sets || []).forEach((s, si) => {
        h += '<div class="setgrid' + (showWeight ? '' : ' nowt') + (s.done ? ' done' : '') + '"><span class="sn">' + (si + 1) + '</span>'
          + (showWeight ? '<input inputmode="decimal" data-f="w" data-ei="' + ei + '" data-si="' + si + '" value="' + esc(AF.wOut(s.w, unit)) + '" aria-label="Weight set ' + (si + 1) + '">' : '')
          + '<input inputmode="numeric" data-f="r" data-ei="' + ei + '" data-si="' + si + '" value="' + (s.r == null ? '' : esc(s.r)) + '" aria-label="' + repHead(mode, e, lib) + ' set ' + (si + 1) + '">'
          + '<button class="chk ' + (s.done ? 'on' : '') + '" data-a="toggleSet" data-ei="' + ei + '" data-si="' + si + '" aria-label="Complete set ' + (si + 1) + '">' + CHECK + '</button></div>';
      });
      h += '<div class="settools"><button class="addset" data-a="addSet" data-ei="' + ei + '">Add set</button>' + (e.sets.length > 1 ? '<button class="addset" data-a="rmSet" data-ei="' + ei + '">Remove set</button>' : '') + '</div>';
    }
    return h + '</article>';
  }

  function paintSheet() {
    const root = $('#sheet');
    const prev = root.querySelector('.sheet');
    const y = prev ? prev.scrollTop : 0;
    const html = sheetHTML();
    if (!html) { closeSheet(true); return; }
    root.classList.add('on');
    document.body.classList.add('sheet-open');
    root.innerHTML = '<div class="backdrop" data-a="navBack"></div><div class="sheet" role="dialog"><button class="back" data-a="navBack">‹ Back</button>' + html + '</div>';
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
  function sheetHTML() {
    if (UI.mode === 'summary') return summaryHTML();
    if (UI.mode === 'session') return sessionHTML();
    if (UI.mode === 'swap') return swapHTML();
    if (UI.mode === 'planSwap') return planSwapHTML();
    if (UI.mode === 'train') return trainHTML();
    if (UI.mode === 'active') return activeHTML();
    if (UI.mode === 'different') return differentHTML();
    if (UI.mode === 'dates') return datesHTML();
    if (UI.mode === 'addlog') return swapHTML();
    if (UI.mode === 'day') return dayHTML();
    if (UI.mode === 'move') return moveHTML();
    if (UI.mode === 'add') return addHTML();
    if (UI.mode === 'item') return itemHTML();
    return '';
  }
  function summaryHTML() {
    const w = (S.workouts || []).find(x => x.id === UI.summaryId);
    if (!w) return '';
    const sm = w.summary || {};
    const hints = hintsFor(w);
    const vol = sm.volume != null ? sm.volume : volumeOf(w);
    const volN = vol ? (unit === 'kg' ? Math.round(vol / 2.20462) : Math.round(vol)) : 0;
    const prs = sm.prs || [];
    let h = '<div class="grab"></div><p class="eyebrow">Saved</p><h3>' + esc(w.title || 'Workout') + '</h3><p class="lede">' + [sm.durMin ? sm.durMin + ' min' : '', sm.sets ? sm.sets + ' sets' : '', volN ? volN.toLocaleString('en-US') + ' ' + AF.unitLabel(unit) : ''].filter(Boolean).join(' · ') + '</p>';
    if (prs.length) h += '<div class="sugblock"><p>PRs</p>' + prs.map(t => '<p>' + esc(t) + '</p>').join('') + '</div>';
    if (hints.length) h += '<div class="sugblock">' + hints.map(t => '<p>' + esc(t) + '</p>').join('') + '</div>';
    h += sessionBody(w);
    h += '<button class="go" data-a="closeSheet">Done</button>';
    return h;
  }
  function sessionHTML() {
    const w = (S.workouts || []).find(x => x.id === UI.sessionId);
    if (!w) return '';
    return '<div class="grab"></div><p class="eyebrow">' + esc(AF.fmtLong(w.date)) + '</p><h3>' + esc(w.title || 'Workout') + '</h3>' + sessionBody(w)
      + '<button class="go" data-a="editSession">Edit</button><button class="texty danger" data-a="deleteSession">Delete</button>';
  }
  function sessionBody(w) {
    if (!(w.exercises || []).length) return '<p class="lede">Logged.</p>';
    return '<ul class="recap">' + w.exercises.map(e => {
      const done = (e.sets || []).filter(s => s.done);
      let detail = 'Not logged';
      if (done.length && exMode(e) === 'check') detail = 'Done';
      else if (done.length && exMode(e) === 'min') detail = done[0].r + ' min';
      else if (done.length) detail = done.map(s => (s.w ? AF.wOut(s.w, unit) : 'BW') + '×' + (s.r == null ? '—' : s.r)).join(' · ');
      return '<li><b>' + esc(exName(e)) + '</b><span>' + esc(detail) + '</span></li>';
    }).join('') + '</ul>';
  }
  function swapList(ids) {
    return ids.map(id => {
      const lib = AF.LIB[id] || AF.resolveEx(id, PE);
      return '<button class="choice" data-a="' + (UI.mode === 'addlog' ? 'addDuringEx' : 'doSwap') + '" data-id="' + esc(id) + '"><b>' + esc(lib.n) + '</b><small>' + esc([lib.m, lib.eq].filter(Boolean).join(' · ')) + '</small></button>';
    }).join('');
  }
  function swapHTML() {
    const adding = UI.mode === 'addlog';
    const e = !adding && S.active && S.active.exercises[UI.swapEi];
    if (!adding && !e) return '';
    const day = { code: S.active && S.active.code };
    const q = (UI.swapQ || '').trim().toLowerCase();
    const base = e ? AF.alternatives(exId(e), day, PE).filter(id => id !== exId(e)) : [];
    const pool = q ? Object.keys(AF.LIB).filter(id => AF.LIB[id].n.toLowerCase().indexOf(q) >= 0 || (AF.LIB[id].m || '').toLowerCase().indexOf(q) >= 0) : base;
    let h = '<div class="grab"></div><h3>' + (adding ? 'Add exercise' : 'Swap ' + esc(exName(e))) + '</h3>';
    if (!adding) h += '<div class="seg"><button class="' + (UI.swapAlways ? '' : 'on') + '" data-a="swapScope" data-v="0">Just today</button><button class="' + (UI.swapAlways ? 'on' : '') + '" data-a="swapScope" data-v="1">Always</button></div>';
    h += '<label class="field">Search<input data-swapq="1" value="' + esc(UI.swapQ || '') + '" placeholder="Bench, row, curl…"></label>';
    h += swapList(pool.slice(0, 12));
    if (!pool.length) h += '<p class="fine">No matches. Add your own below.</p>';
    h += '<label class="field">Custom exercise<input id="customName" value="' + esc(UI.customName || '') + '" placeholder="Name it"></label>';
    h += '<button class="go alt" data-a="addCustom">Add custom</button>';
    return h + '<button class="texty" data-a="sheetBack">Cancel</button>';
  }
  function datesHTML() {
    const t = AF.today();
    const cursor = UI.dateCursor || viewDate();
    const d = AF.pkey(cursor);
    const y = d.getFullYear(), m = d.getMonth(), dim = new Date(y, m + 1, 0).getDate();
    const start = (new Date(y, m, 1).getDay() + 6) % 7;
    let cells = '';
    for (let i = 0; i < start; i++) cells += '<i></i>';
    for (let day = 1; day <= dim; day++) {
      const key = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      const future = key > t;
      cells += '<button class="cal ' + (key === viewDate() ? 'now' : '') + (future ? ' future' : '') + '" data-a="setDate" data-date="' + key + '"' + (future ? ' disabled' : '') + '>' + day + '</button>';
    }
    return '<div class="grab"></div><h3>Log for</h3><div class="row" style="margin:8px 0"><button class="icon" data-a="dateNav" data-n="-1" aria-label="Previous month">‹</button><b>' + ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m] + ' ' + y + '</b><button class="icon" data-a="dateNav" data-n="1" aria-label="Next month">›</button></div><div class="cals">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => '<b>' + x + '</b>').join('') + cells + '</div><p class="fine">Past days and today. Nothing in the future.</p>';
  }
  function differentHTML() {
    const opts = [['PUSH', 'Push'], ['PULL', 'Pull'], ['LEGS', 'Legs'], ['ARMS', 'Arms'], ['EMPTY', 'Empty workout']];
    let h = '<div class="grab"></div><h3>Do something else</h3><p class="fine">The plan stays. This is just today.</p>';
    opts.forEach(o => { h += '<button class="choice" data-a="startCode" data-code="' + o[0] + '"><b>' + o[1] + '</b></button>'; });
    return h;
  }
  function activeHTML() {
    let h = '<div class="grab"></div><h3>Active day</h3><p class="fine">Pick one. Minutes are optional.</p><div class="acts">';
    Object.keys(ACTS).forEach(id => {
      h += '<button class="act ' + (UI.act === id ? 'on' : '') + '" data-a="pickAct" data-act="' + id + '">' + ACTS[id] + '</button>';
    });
    h += '</div><label class="field">Minutes<input id="actMin" inputmode="numeric" placeholder="How long" value="' + esc(UI.actMin || '') + '"></label>';
    h += '<label class="field">Distance, miles<input id="actDist" inputmode="decimal" placeholder="Optional" value="' + esc(UI.actDist || '') + '"></label>';
    h += '<label class="field">Note<input id="actNote" placeholder="Optional" value="' + esc(UI.actNote || '') + '"></label>';
    h += '<button class="go" data-a="logActive">Log it</button>';
    return h;
  }
  function trainHTML() {
    const codes = ['PUSH', 'PULL', 'LEGS', 'ARMS', 'ACT'];
    let h = '<div class="grab"></div><h3>Train anyway</h3><p class="fine">Today only. The weekly plan stays put.</p>';
    codes.forEach(code => {
      const d = dayByCode(code);
      if (!d) return;
      h += '<button class="choice" data-a="trainCode" data-code="' + code + '"><b>' + esc(d.title) + '</b><small>' + esc(d.note || '') + '</small></button>';
    });
    return h;
  }
  function ensureEdit() {
    if (!UI.edit || UI.edit.date !== UI.editDate) UI.edit = AF.dayFor(PE, UI.editDate);
  }
  function dayHTML() {
    ensureEdit();
    const day = UI.edit, k = UI.editDate;
    let h = '<div class="grab"></div><p class="eyebrow">' + esc(AF.fmtLong(k)) + '</p><h3>' + esc(day.title) + '</h3>';
    if (day.kind === 'rest' || day.kind === 'hockey' || day.kind === 'active') h += '<p class="lede">' + esc(day.note || '') + '</p>';
    h += '<div class="stack">';
    let prevSection = '';
    day.items.forEach((it, i) => {
      const lib = AF.resolveEx(it.id, PE);
      if (it.section && it.section !== prevSection) h += '<p class="fine">' + esc(it.section) + (it.sectionNote ? ' · ' + esc(it.sectionNote) : '') + '</p>';
      prevSection = it.section || '';
      h += '<div class="editrow"><button class="grow" data-a="editItem" data-i="' + i + '"><b>' + esc(lib.n) + '</b><small>' + esc(AF.prescript(it, unit, PE)) + '</small></button><span class="nudges"><button data-a="moveItem" data-i="' + i + '" data-dir="-1" aria-label="Move up"' + (i ? '' : ' disabled') + '>↑</button><button data-a="moveItem" data-i="' + i + '" data-dir="1" aria-label="Move down"' + (i < day.items.length - 1 ? '' : ' disabled') + '>↓</button></span></div>';
    });
    h += '</div>';
    if (day.kind === 'lift') h += '<button class="addset wide" data-a="openAdd">Add exercise</button>';
    h += '<button class="choice" data-a="openMove"><b>Move to…</b><small>Swap with another day</small></button>';
    h += '<button class="go" data-a="applyEvery">Use this every ' + AF.DOW[AF.dowMon(k)] + '</button>';
    h += '<button class="texty danger" data-a="resetDay">Reset this weekday to the current plan</button>';
    return h;
  }
  function itemHTML() {
    ensureEdit();
    const it = UI.edit.items[UI.item];
    if (!it) return '';
    const lib = AF.resolveEx(it.id, PE);
    const step = lib.small || lib.inc === 2.5 ? 2.5 : 5;
    let h = '<div class="grab"></div><button class="texty left" data-a="sheetDay">‹ Day</button><h3>' + esc(lib.n) + '</h3>';
    if ((it.mode || 'sets') === 'sets' || it.mode === 'side') {
      h += stepper('Sets', it.sets, 'sets', 1);
      if (it.mode === 'side') h += stepper('Reps each side', it.lo, 'lo', 1);
      else h += '<div class="split"><div>' + stepper('Reps from', it.lo, 'lo', 1) + '</div><div>' + stepper('Reps to', it.hi, 'hi', 1) + '</div></div>';
      if (!lib.nowt) {
        h += '<label class="field">Target ' + AF.unitLabel(unit) + '<input inputmode="decimal" data-planw="1" data-i="' + UI.item + '" value="' + esc(AF.wOut(it.w, unit)) + '" placeholder="Optional"></label>';
        h += '<p class="fine">Stepper jumps ' + step + '. Typing a number is fine too.</p>';
      }
    } else if (it.mode === 'hold') {
      h += stepper('Sets', it.sets, 'sets', 1) + stepper('Seconds each side', it.lo, 'lo', 5);
    } else if (it.mode === 'dist') {
      h += stepper('Reps', it.sets, 'sets', 1) + stepper('Yards', it.lo, 'lo', 5);
    } else if (it.mode === 'min') {
      h += stepper('Minutes from', it.lo, 'lo', 5) + stepper('Minutes to', it.hi, 'hi', 5);
    } else h += '<p class="lede">Tap to complete. Nothing to count.</p>';
    h += '<button class="choice" data-a="openSwapPlan"><b>Swap exercise</b><small>Same muscle</small></button>';
    h += '<button class="texty danger" data-a="removeItem">Remove</button>';
    return h;
  }
  function stepper(label, val, key, by) {
    return '<div class="stepper"><span>' + label + '</span><button data-a="step" data-key="' + key + '" data-by="-' + by + '" aria-label="Decrease ' + label + '">−</button><b>' + esc(val) + '</b><button data-a="step" data-key="' + key + '" data-by="' + by + '" aria-label="Increase ' + label + '">+</button></div>';
  }
  function moveHTML() {
    const k = UI.editDate;
    const ws = AF.weekStart(k);
    let h = '<div class="grab"></div>' + (UI.moveFromPlan ? '' : '<button class="texty left" data-a="sheetDay">‹ Day</button>') + '<h3>Move ' + AF.DOW[AF.dowMon(k)] + ' to…</h3>';
    h += '<div class="seg"><button class="' + (UI.every ? '' : 'on') + '" data-a="scope" data-v="0">This week</button><button class="' + (UI.every ? 'on' : '') + '" data-a="scope" data-v="1">Every week</button></div>';
    for (let i = 0; i < 7; i++) {
      const d = AF.addDays(ws, i);
      if (d === k) continue;
      const day = AF.dayFor(PE, d);
      h += '<button class="choice" data-a="doMove" data-date="' + d + '"><b>' + AF.DOW[i] + ' ' + AF.pkey(d).getDate() + '</b><small>' + esc(day.title) + '</small></button>';
    }
    return h;
  }
  function addHTML() {
    ensureEdit();
    if (UI.pickMuscle) {
      const g = AF.libraryGroups(UI.edit).find(x => x.m === UI.pickMuscle);
      let h = '<div class="grab"></div><button class="texty left" data-a="addBack">‹ Muscles</button><h3>' + esc(UI.pickMuscle) + '</h3>';
      (g ? g.ids : []).forEach(id => {
        const lib = AF.LIB[id];
        h += '<button class="choice" data-a="addEx" data-id="' + id + '"><b>' + esc(lib.n) + '</b><small>' + esc(lib.eq || '') + '</small></button>';
      });
      return h;
    }
    let h = '<div class="grab"></div><button class="texty left" data-a="sheetDay">‹ Day</button><h3>Add exercise</h3>';
    AF.libraryGroups(UI.edit).forEach(g => {
      h += '<button class="choice" data-a="pickMuscle" data-m="' + esc(g.m) + '"><b>' + esc(g.m) + '</b><small>' + g.ids.length + '</small></button>';
    });
    return h;
  }
  function planSwapHTML() {
    ensureEdit();
    const it = UI.edit.items[UI.item];
    if (!it) return '';
    const ids = AF.alternatives(it.id, UI.edit, PE);
    let h = '<div class="grab"></div><button class="texty left" data-a="editItemBack">‹ Exercise</button><h3>Swap</h3>';
    ids.forEach(id => {
      const lib = AF.LIB[id];
      h += '<button class="choice' + (id === it.id ? ' cur' : '') + '" data-a="swapPlan" data-id="' + id + '"><b>' + esc(lib.n) + '</b><small>' + esc(lib.eq || lib.m) + '</small></button>';
    });
    return h;
  }

  function freshItem(id, prev) {
    const lib = AF.resolveEx(id, PE);
    const mode = lib.mode || 'sets';
    const prevMode = prev ? (prev.mode || 'sets') : mode;
    const same = !!(prev && prevMode === mode);
    const sets = same ? (prev.planned || (prev.sets && prev.sets.length) || 3) : (mode === 'hold' ? 2 : mode === 'check' || mode === 'min' ? 1 : mode === 'dist' ? 4 : 3);
    const lo = same ? exLo(prev) : (mode === 'hold' ? 20 : mode === 'dist' ? 10 : mode === 'min' ? 20 : mode === 'side' ? 6 : 8);
    const hi = same ? exHi(prev) : (mode === 'hold' || mode === 'dist' || mode === 'side' ? lo : mode === 'min' ? 30 : 12);
    const item = { id: id, sets: sets, lo: lo, hi: hi, mode: mode, w: null };
    if (lib.side) item.side = lib.side;
    return item;
  }
  function applySwap(id) {
    const e = S.active && S.active.exercises[UI.swapEi];
    if (!e) return;
    const from = exId(e);
    const fresh = buildEx(freshItem(id, e));
    fresh.sets.forEach((s, i) => { if (e.sets[i] && e.sets[i].done) fresh.sets[i] = e.sets[i]; });
    S.active.exercises[UI.swapEi] = fresh;
    const always = !!UI.swapAlways;
    if (always) rememberSwap(from, id, S.active.code);
    saveStore();
    UI.mode = null;
    render();
    toast(always ? 'Swapped from now on' : 'Swapped for today');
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
        const mode = lib.mode || 'sets';
        const next = Object.assign({}, it, { id: toId, mode: mode });
        if (lib.side) next.side = lib.side; else delete next.side;
        if ((it.mode || 'sets') !== mode) {
          if (mode === 'hold') { next.sets = 2; next.lo = 20; next.hi = 20; next.w = null; }
          else if (mode === 'dist') { next.lo = 10; next.hi = 10; next.w = null; }
          else if (mode === 'side') { next.hi = next.lo; }
          else if (mode === 'min') { next.sets = 1; next.lo = 20; next.hi = 30; }
          else if (mode === 'check') { next.sets = 1; }
        }
        return next;
      });
      return hit ? Object.assign({}, day, { items: items }) : day;
    }
    if (PE.fit && Array.isArray(PE.fit.template)) PE.fit.template = PE.fit.template.map(patch);
    Object.keys((PE.fit && PE.fit.weeks) || {}).forEach(ws => {
      Object.keys(PE.fit.weeks[ws] || {}).forEach(i => { PE.fit.weeks[ws][i] = patch(PE.fit.weeks[ws][i]); });
    });
    savePlan();
  }
  function addExerciseNow(id) {
    if (!S.active) return;
    S.active.exercises.push(buildEx(freshItem(id)));
    saveStore();
    UI.mode = null;
    render();
  }
  function commitDay() {
    AF.setDay(PE, UI.editDate, UI.edit);
    savePlan();
  }
  function refreshEditSheets() { render(); }

  let navApplying = false;
  function snapshot() { return { af: 1, tab: UI.tab, logging: !!UI.logging, mode: UI.mode || null, logDate: UI.logDate || null }; }
  function goBack() {
    if (history.state && history.state.af) history.back();
    else {
      if (UI.logging) { readLogInputs(); saveStore(); }
      UI.mode = null; UI.logging = false; render();
    }
  }
  function openMode(mode) { UI.mode = mode; paintSheet(); }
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
    start() { startToday(); },
    resume() { if (S.active) openLog(); },
    navBack() { goBack(); },
    minLog() { goBack(); },
    discard() {
      if (!S.active) return;
      if (!confirm('Discard this workout?')) return;
      S.active = null; UI.logging = false; saveStore(); render(); toast('Discarded');
    },
    finish() { finish(); },
    toggleSet(el) {
      readLogInputs();
      const e = S.active && S.active.exercises[+el.dataset.ei];
      const s = e && e.sets[+el.dataset.si];
      if (!s) return;
      s.done = !s.done;
      if (s.done && exMode(e) !== 'check') {
        if (s.r == null) s.r = exLo(e);
        if (exMode(e) !== 'min' && unfinished(S.active)) startRest(e.rest || AF.resolveEx(exId(e), PE).rest || 90);
        else if (S.active && exMode(e) !== 'min') S.active.restEnd = null;
      }
      haptic(s.done ? 18 : 8);
      saveSoon();
      paintLog();
    },
    addSet(el) {
      readLogInputs();
      const e = S.active.exercises[+el.dataset.ei];
      const prev = e.sets[e.sets.length - 1];
      e.sets.push({ w: prev ? prev.w : null, r: exLo(e), done: false });
      saveSoon(); paintLog();
    },
    rmSet(el) {
      readLogInputs();
      const e = S.active.exercises[+el.dataset.ei];
      if (!e || e.sets.length < 2) return;
      e.sets.pop();
      saveSoon(); paintLog();
    },
    addOptional() {
      if (!S.active || !S.active.optional) return;
      S.active.exercises = S.active.exercises.concat(S.active.optional);
      S.active.optional = [];
      saveSoon(); paintLog();
    },
    openSwap(el) { readLogInputs(); UI.swapEi = +el.dataset.ei; UI.swapQ = ''; UI.swapAlways = false; UI.mode = 'swap'; paintSheet(); },
    swapScope(el) { UI.swapAlways = el.dataset.v === '1'; paintSheet(); },
    doSwap(el) { applySwap(el.dataset.id); },
    addDuring() { readLogInputs(); UI.swapQ = ''; UI.mode = 'addlog'; paintSheet(); },
    addDuringEx(el) { addExerciseNow(el.dataset.id); },
    addCustom() {
      const name = ((document.getElementById('customName') || {}).value || '').trim();
      if (!name) { toast('Name the exercise'); return; }
      const id = 'cx_' + AF.uid();
      if (!PE.customEx || typeof PE.customEx !== 'object') PE.customEx = {};
      const muscle = UI.mode === 'swap' && S.active && S.active.exercises[UI.swapEi] ? (AF.resolveEx(exId(S.active.exercises[UI.swapEi]), PE).m || 'Other') : 'Other';
      PE.customEx[id] = { n: name, m: muscle };
      savePlan();
      if (UI.mode === 'addlog') addExerciseNow(id);
      else applySwap(id);
    },
    restAdj(el) {
      if (!S.active || !S.active.restEnd) return;
      S.active.restEnd += (+el.dataset.v) * 1000;
      S.active.restFired = false;
      saveSoon();
      paintRest();
    },
    restSkip() { if (S.active) S.active.restEnd = null; saveSoon(); paintRest(); },
    habit(el) {
      const id = el.dataset.id;
      if (!id) return;
      const k = AF.today();
      if (!S.habitLog || typeof S.habitLog !== 'object') S.habitLog = {};
      const day = S.habitLog[k] = S.habitLog[k] || {};
      if (day[id]) delete day[id]; else day[id] = true;
      saveStore();
      haptic(12);
      render();
      const card = document.getElementById('habits');
      if (card) card.scrollIntoView({ block: 'nearest' });
    },
    crunchVisit() {
      const k = AF.today();
      S.fit3.crunch[k] = true;
      saveStore(); haptic(12); render(); toast('Crunch visit counted');
    },
    undo() {
      if (!undoId) return;
      const i = S.workouts.findIndex(w => w.id === undoId);
      if (i >= 0) S.workouts.splice(i, 1);
      undoId = null; saveStore(); render(); toast('Undone');
    },
    different() { UI.mode = 'different'; paintSheet(); },
    logSheet() { openActive(viewDate(), null); },
    logWalk() {
      const meta = AF.ohioMeta(viewDate());
      openActive(viewDate(), 'walk', meta && meta.walkMin);
    },
    toggleOhio() { UI.ohioOpen = UI.ohioOpen === false; render(); },
    startEmpty() { startDay(viewDate(), { kind: 'lift', code: 'CUSTOM', title: 'Workout', place: 'crunch', note: 'Add whatever you want.', items: [], optional: [] }); },
    startCode(el) {
      UI.mode = null;
      if (!navApplying) history.replaceState(snapshot(), '');
      hideSheet();
      if (el.dataset.code === 'EMPTY') { actions.startEmpty(); return; }
      const d = dayByCode(el.dataset.code);
      if (d) startDay(viewDate(), d);
    },
    calDay(el) {
      const k = el.dataset.date;
      if (!k || k > AF.today()) { toast('No future dates'); return; }
      UI.logDate = k === AF.today() ? null : k;
      UI.tab = 'today';
      UI.mode = null;
      if (!navApplying) history.pushState(snapshot(), '');
      render();
    },
    trainAnyway() { UI.mode = 'train'; paintSheet(); },
    trainCode(el) {
      const d = dayByCode(el.dataset.code);
      UI.mode = null; closeSheet(true);
      if (d) startDay(AF.today(), d);
    },
    openDay(el) {
      UI.editDate = el.dataset.date;
      UI.edit = AF.dayFor(PE, UI.editDate);
      UI.mode = 'day'; UI.every = false; UI.pickMuscle = null;
      paintSheet();
    },
    editItem(el) { UI.item = +el.dataset.i; UI.mode = 'item'; paintSheet(); },
    editItemBack() { UI.mode = 'item'; paintSheet(); },
    sheetDay() { UI.mode = 'day'; paintSheet(); },
    sheetBack() { UI.mode = null; closeSheet(true); paintLog(); },
    closeSheet() { goBack(); },
    pickDate() { UI.dateCursor = viewDate(); openMode('dates'); },
    dateNav(el) {
      const d = AF.pkey(UI.dateCursor || viewDate());
      d.setMonth(d.getMonth() + (el.dataset.n === '1' ? 1 : -1));
      const next = AF.dkey(d);
      if (el.dataset.n === '1' && next.slice(0, 7) > AF.today().slice(0, 7)) return;
      UI.dateCursor = next;
      paintSheet();
    },
    setDate(el) {
      const k = el.dataset.date;
      if (!k || k > AF.today()) { toast('No future dates'); return; }
      UI.logDate = k === AF.today() ? null : k;
      UI.mode = null;
      if (!navApplying) history.replaceState(snapshot(), '');
      render();
    },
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
    editSession() {
      const w = (S.workouts || []).find(x => x.id === UI.sessionId);
      if (!w) return;
      UI.logDate = w.date === AF.today() ? null : w.date;
      if (isActivity(w) && !isLift(w)) {
        UI.editDate = w.date;
        UI.editId = w.id;
        UI.act = w.activity || 'other';
        UI.actMin = w.summary && w.summary.durMin ? String(w.summary.durMin) : '';
        UI.actDist = w.dist != null ? String(w.dist) : '';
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
      if (!navApplying) history.replaceState(snapshot(), '');
      render();
      toast('Deleted');
    },
    step(el) {
      const it = UI.edit.items[UI.item];
      const key = el.dataset.key;
      it[key] = Math.max(1, (+it[key] || 1) + (+el.dataset.by));
      if (key === 'sets') it.sets = Math.min(10, it.sets);
      if (it.hi < it.lo) { if (key === 'lo') it.hi = it.lo; else it.lo = it.hi; }
      if ((it.mode === 'hold' || it.mode === 'side' || it.mode === 'dist') && key === 'lo') it.hi = it.lo;
      commitDay(); paintSheet();
    },
    moveItem(el) {
      const i = +el.dataset.i, dir = +el.dataset.dir, items = UI.edit.items;
      const j = i + dir;
      if (j < 0 || j >= items.length) return;
      const tmp = items[i]; items[i] = items[j]; items[j] = tmp;
      commitDay(); paintSheet();
    },
    openAdd() { UI.mode = 'add'; UI.pickMuscle = null; paintSheet(); },
    pickMuscle(el) { UI.pickMuscle = el.dataset.m; paintSheet(); },
    addBack() { UI.pickMuscle = null; paintSheet(); },
    addEx(el) {
      const lib = AF.LIB[el.dataset.id];
      const mode = lib.mode || 'sets';
      const seeded = freshItem(el.dataset.id);
      if (lib.small && mode === 'sets') { seeded.sets = 2; seeded.lo = 10; seeded.hi = 15; }
      UI.edit.items.push(AF.normalizeDay({ items: [seeded] }, PE).items[0]);
      commitDay();
      UI.mode = 'day'; paintSheet(); render();
    },
    removeItem() {
      if (!confirm('Remove this exercise from the day?')) return;
      UI.edit.items.splice(UI.item, 1);
      commitDay(); UI.mode = 'day'; render();
    },
    openSwapPlan() { UI.mode = 'planSwap'; paintSheet(); },
    swapPlan(el) {
      const it = UI.edit.items[UI.item];
      it.id = el.dataset.id;
      const lib = AF.resolveEx(it.id, PE);
      it.mode = lib.mode || 'sets';
      commitDay(); UI.mode = 'item'; render();
    },
    openMove() { UI.moveFromPlan = false; UI.mode = 'move'; paintSheet(); },
    openMoveDay(el) {
      UI.editDate = el.dataset.date;
      UI.edit = AF.dayFor(PE, UI.editDate);
      UI.every = false;
      UI.moveFromPlan = true;
      UI.mode = 'move';
      paintSheet();
    },
    moveTomorrow() {
      const k = AF.today();
      const next = AF.addDays(k, 1);
      const from = AF.dayFor(PE, k);
      AF.swapDays(PE, k, next, false);
      savePlan();
      haptic(12);
      toast(from.title + ' moved to ' + AF.DOW[AF.dowMon(next)]);
      render();
    },
    openActive(el) { openActive(AF.today(), el && el.dataset.act); },
    pickAct(el) {
      UI.actMin = (document.getElementById('actMin') || {}).value || '';
      UI.actDist = (document.getElementById('actDist') || {}).value || '';
      UI.actNote = (document.getElementById('actNote') || {}).value || '';
      UI.act = el.dataset.act;
      paintSheet();
    },
    logActive() { logActive(); },
    scope(el) { UI.every = el.dataset.v === '1'; paintSheet(); },
    doMove(el) {
      AF.swapDays(PE, UI.editDate, el.dataset.date, !!UI.every);
      savePlan();
      toast(UI.every ? 'Swapped every week' : 'Swapped this week');
      UI.mode = null; closeSheet(true); render();
    },
    applyEvery() {
      AF.setTemplateDay(PE, UI.editDate, UI.edit);
      const ws = AF.weekStart(UI.editDate), i = String(AF.dowMon(UI.editDate));
      if (PE.fit.weeks[ws]) {
        delete PE.fit.weeks[ws][i];
        if (!Object.keys(PE.fit.weeks[ws]).length) delete PE.fit.weeks[ws];
      }
      savePlan();
      toast('Every ' + AF.DOW[AF.dowMon(UI.editDate)] + ' updated');
      render();
    },
    resetDay() {
      if (!confirm('Reset this weekday to the 5-day plan? Other weeks you already changed stay. Logged workouts stay.')) return;
      const fresh = AF.defaultWeek()[AF.dowMon(UI.editDate)];
      UI.edit = AF.normalizeDay(AF.clone(fresh), PE);
      AF.setTemplateDay(PE, UI.editDate, UI.edit);
      const ws = AF.weekStart(UI.editDate), i = String(AF.dowMon(UI.editDate));
      if (PE.fit.weeks[ws]) { delete PE.fit.weeks[ws][i]; if (!Object.keys(PE.fit.weeks[ws]).length) delete PE.fit.weeks[ws]; }
      savePlan();
      toast('Day reset');
      UI.mode = 'day'; render();
    },
    pickChart(el) {
      UI.chart = el.dataset.id;
      render();
      const b = document.querySelector('.chips button.on');
      if (b && b.parentElement) b.parentElement.scrollLeft = Math.max(0, b.offsetLeft - 12);
    },
    openSession(el) { UI.sessionId = el.dataset.id; UI.mode = 'session'; paintSheet(); },
  };

  document.body.addEventListener('click', ev => {
    const t = ev.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const fn = actions[t.dataset.a];
    if (!fn) return;
    fn(t);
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
    if (t.dataset.planw && UI.edit) {
      const it = UI.edit.items[+t.dataset.i];
      if (!it) return;
      it.w = AF.wIn(t.value, unit);
      if (it.w == null) delete it.wAt; else it.wAt = Date.now();
      commitDay();
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveStore(); });

  function boot() {
    const q = new URLSearchParams(location.search).get('date');
    if (q) AF.setToday(q);
    const loaded = AF.load(localStorage);
    S = loaded.S; PE = loaded.PE;
    badStore = !!loaded.badStore;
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
      const sheet = e.target.closest('.sheet');
      swipe = { x: t.clientX, y: t.clientY, edge: t.clientX < 28, sheet: sheet };
    }, { passive: true });
    document.addEventListener('touchend', e => {
      if (!swipe) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
      const back = swipe.edge && dx > 72 && Math.abs(dx) > Math.abs(dy);
      const down = swipe.sheet && dy > 90 && dy > Math.abs(dx) && swipe.y < swipe.sheet.getBoundingClientRect().top + 110;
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
