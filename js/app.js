/* Arnold Fit v4.1 — one-tap workout tags, no set logging. */
'use strict';
(function () {
  const AF = window.AF;
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const PILLS = [
    { id: 'workout', label: 'Workout', lift: true },
    { id: 'hockey', label: 'Hockey', lift: false },
    { id: 'mtb', label: 'MTB', lift: false },
    { id: 'walk', label: 'Walk', lift: false },
    { id: 'run', label: 'Run', lift: false },
  ];
  const CHECK3 = [{ id: 'steps', label: '10k Steps' }, { id: 'workout', label: 'Workout' }, { id: 'bible', label: 'Bible' }];
  const UI = { tab: 'today', mode: null, logDate: null, stripEnd: null, openCode: null, dateCursor: null, note: '' };
  let S, PE, navApplying = false;

  const $ = sel => document.querySelector(sel);
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2200);
  }
  function haptic(p) {
    if (S.settings && S.settings.haptics === false) return;
    try { if (navigator.vibrate) navigator.vibrate(p || 12); } catch (e) {}
  }
  function saveStore() {
    try { localStorage.setItem(AF.STORE_KEY, JSON.stringify(S)); }
    catch (e) { toast('Could not save on this phone'); }
  }
  function viewDate() {
    const t = AF.today();
    return UI.logDate && UI.logDate <= t ? UI.logDate : t;
  }
  function shortDate(k) {
    const d = AF.pkey(k);
    return AF.DOW[AF.dowMon(k)] + ' ' + d.getDate();
  }
  function logsOn(k) {
    return (S.workouts || []).filter(w => w && w.date === k && w.endedAt);
  }
  function tagOf(w) {
    if (!w) return 'custom';
    if (w.tag === 'custom') return 'custom';
    if (w.tag && PILLS.some(p => p.id === w.tag)) return w.tag;
    const code = String(w.code || '').toUpperCase();
    if (code === 'PUSH' || code === 'PULL' || code === 'LEGS' || code === 'ARMS' || w.kind === 'lift' || w.place === 'crunch') return 'workout';
    const act = String(w.activity || '').toLowerCase();
    if (act === 'mtb' || act === 'walk' || act === 'hockey' || act === 'run') return act;
    const t = String(w.title || '').toLowerCase();
    if (/hockey/.test(t)) return 'hockey';
    if (/mtb|mountain|bike/.test(t)) return 'mtb';
    if (/\brun/.test(t)) return 'run';
    if (/walk/.test(t)) return 'walk';
    if (/\b(push|pull|legs?|arms?|workout)\b/.test(t)) return 'workout';
    return 'custom';
  }
  function tagLabel(w) {
    const id = typeof w === 'string' ? w : tagOf(w);
    if (id === 'custom') return (w && w.title) || 'Custom';
    const p = PILLS.find(x => x.id === id);
    return p ? p.label : id;
  }
  function tagsOn(k) {
    const seen = [];
    logsOn(k).forEach(w => {
      const label = tagLabel(w);
      if (seen.indexOf(label) < 0) seen.push(label);
    });
    return seen;
  }
  function tagIdsOn(k) {
    const seen = [];
    logsOn(k).forEach(w => {
      const id = tagOf(w);
      if (seen.indexOf(id) < 0) seen.push(id);
    });
    return seen;
  }
  function checkOn(k, id) {
    const c = (S.checks && S.checks[k]) || {};
    if (id === 'workout') {
      if (c.workout === false) return false;
      if (c.workout === true) return true;
      return logsOn(k).length > 0;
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
  function syncWorkout(k) {
    if (!S.checks || typeof S.checks !== 'object') S.checks = {};
    S.checks[k] = S.checks[k] || {};
    S.checks[k].workout = logsOn(k).length > 0;
  }
  function plannedLabel(k) {
    const day = AF.dayFor(PE, k);
    if (k === '2026-12-29') return 'Travel / Walk';
    return day.title;
  }
  function stripEnd() {
    const t = AF.today();
    const end = UI.stripEnd && UI.stripEnd <= t ? UI.stripEnd : t;
    return end;
  }
  function dateStrip() {
    const end = stripEnd();
    const start = AF.addDays(end, -6);
    const sel = viewDate();
    const nextOff = end >= AF.today();
    let h = '<div class="stripbar"><button class="iconbtn" data-a="stripNav" data-n="-7" aria-label="Previous days">‹</button><div class="strip">';
    for (let i = 0; i < 7; i++) {
      const k = AF.addDays(start, i);
      const future = k > AF.today();
      const letter = ['M', 'T', 'W', 'T', 'F', 'S', 'S'][AF.dowMon(k)];
      h += '<button class="daychip ' + (k === sel ? 'on' : '') + (k === AF.today() ? ' today' : '') + '" data-a="pickDay" data-date="' + k + '"' + (future ? ' disabled' : '') + '><small>' + letter + '</small><b>' + AF.pkey(k).getDate() + '</b>' + (dayScore(k) === 100 ? '<i class="wondot"></i>' : '') + '</button>';
    }
    h += '</div><button class="iconbtn" data-a="stripNav" data-n="7" aria-label="Next days"' + (nextOff ? ' disabled' : '') + '>›</button>';
    h += '<button class="iconbtn" data-a="pickDate" aria-label="Calendar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/></svg></button></div>';
    return h;
  }
  function gaugeSVG(score) {
    const lit = Math.round((score / 100) * 48);
    let ticks = '';
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2 - Math.PI / 2;
      const x1 = 50 + Math.cos(a) * 34, y1 = 50 + Math.sin(a) * 34;
      const x2 = 50 + Math.cos(a) * 46, y2 = 50 + Math.sin(a) * 46;
      ticks += '<line x1="' + x1.toFixed(2) + '" y1="' + y1.toFixed(2) + '" x2="' + x2.toFixed(2) + '" y2="' + y2.toFixed(2) + '" class="' + (i < lit ? 'on' : '') + '"/>';
    }
    return '<svg class="gauge' + (score === 100 ? ' full' : '') + '" viewBox="0 0 100 100" aria-hidden="true">' + ticks + '</svg>';
  }
  function winStreak() {
    let k = AF.today();
    if (dayScore(k) !== 100) k = AF.addDays(k, -1);
    let n = 0;
    while (dayScore(k) === 100) { n++; k = AF.addDays(k, -1); }
    return n;
  }
  function scoreCard(k) {
    const score = dayScore(k);
    const roll = rollStats(AF.today());
    const streak = winStreak();
    const sub = score === 100 ? 'DAY WON' : checkCount(k) + '/3 DONE';
    return '<section class="score s' + score + '" aria-label="Daily score ' + score + ' of 100">'
      + gaugeSVG(score)
      + '<div class="scoremid"><b>' + score + '</b><span class="' + (score === 100 ? 'won' : '') + '">' + sub + '</span></div>'
      + '<div class="scorestat"><b>' + roll.won + ' DAYS WON</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-2.8 7.4-7 9-4.2-1.6-7-4.5-7-9V6l7-3z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg><small>' + (streak ? 'WIN STREAK ' + streak : 'TOTAL WINS') + '</small></div>'
      + '</section>';
  }
  function checkIcon(id) {
    if (id === 'steps') return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 15c2-1 3-4 4-7 2 1 3 3 4 3s2-2 4-2 3 2 4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M5 18h14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
    if (id === 'workout') return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9v6M18 9v6M4 10v4M20 10v4M6 12h12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h6a3 3 0 0 1 3 3v11H8a3 3 0 0 0-3 3V5zM19 5h-6a3 3 0 0 0-3 3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';
  }
  function checksCard(k) {
    const labels = { steps: '10K STEPS', workout: 'WORKOUT', bible: 'BIBLE' };
    return '<section class="group">' + CHECK3.map(x => {
      const on = checkOn(k, x.id);
      return '<button class="check ' + (on ? 'on' : '') + '" data-a="check3" data-id="' + x.id + '" data-date="' + k + '" aria-pressed="' + (on ? 'true' : 'false') + '"><span class="cicon">' + checkIcon(x.id) + '</span><span class="grow"><b>' + labels[x.id] + '</b></span><span class="dot">' + CHECK + '</span></button>';
    }).join('') + '</section>';
  }
  function pillGrid(k) {
    const on = tagIdsOn(k);
    let h = '<div class="pillgrid">' + PILLS.map(p => '<button class="wpill ' + (on.indexOf(p.id) >= 0 ? 'on' : '') + '" data-a="toggleTag" data-tag="' + p.id + '" data-date="' + k + '">' + p.label + '</button>').join('') + '</div>';
    const logs = logsOn(k);
    if (logs.length) {
      h += '<div class="logged">';
      logs.forEach(w => {
        h += '<button class="chipx" data-a="removeLog" data-id="' + esc(w.id) + '">' + esc(tagLabel(w)) + ' ×</button>';
      });
      h += '</div>';
    }
    h += '<div class="addrow"><input id="customAct" maxlength="40" placeholder="Type any activity..." value="' + esc(UI.customName || '') + '"><button class="addbtn" data-a="saveCustom">ADD</button></div>';
    return h;
  }
  function viewToday() {
    const k = viewDate();
    const past = k !== AF.today();
    let h = '<header class="top"><h1>' + (past ? esc(AF.DOW[AF.dowMon(k)].toUpperCase() + ' ' + AF.pkey(k).getDate()) : 'TODAY') + '</h1>';
    if (past) h += '<button class="backtoday" data-a="backToday">Back to Today</button>';
    h += '</header>';
    h += dateStrip();
    h += scoreCard(k);
    h += checksCard(k);
    h += '<h2>LOG ACTIVITY</h2><section class="session">';
    h += pillGrid(k);
    h += '</section>';
    return h;
  }
  function viewTrain() {
    let h = '<header class="top"><h1>TRAIN</h1></header>';
    const code = UI.openCode || 'PUSH';
    h += '<div class="segtrain">';
    ['PUSH', 'PULL', 'LEGS', 'ARMS'].forEach(c => {
      h += '<button class="' + (c === code ? 'on' : '') + '" data-a="toggleSplit" data-code="' + c + '">' + c + '</button>';
    });
    h += '</div>';
    const i = (PE.fit.template || []).findIndex(d => d && d.code === code);
    const day = i >= 0 ? AF.normalizeDay(AF.clone(PE.fit.template[i]), PE) : null;
    if (day) {
      h += '<section class="group ref">';
      let prev = '';
      (day.items || []).forEach(it => {
        const lib = AF.resolveEx(it.id, PE);
        if (it.section && it.section !== prev) h += '<p class="refsec">' + esc(it.section) + (it.sectionNote ? ' · ' + esc(it.sectionNote) : '') + '</p>';
        prev = it.section || '';
        h += '<div class="refrow"><b>' + esc(lib.n) + '</b><span class="badge">' + esc(AF.prescript(it, 'lb', PE)) + '</span></div>';
      });
      h += '<button class="go" data-a="logTag" data-tag="workout">LOG WORKOUT</button></section>';
    }
    return h;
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
      cells += '<button class="day ' + (score ? 'p' + score : '') + (key === AF.today() ? ' now' : '') + (future ? ' future' : '') + '" data-a="jumpDay" data-date="' + key + '"' + (future ? ' disabled' : '') + '>' + day + '</button>';
    }
    return '<section class="group" style="padding:12px"><div class="heat">' + cells + '</div></section>';
  }
  function recentDays() {
    const dates = {};
    (S.workouts || []).forEach(w => { if (w && w.endedAt && w.date) dates[w.date] = 1; });
    Object.keys(S.checks || {}).forEach(k => { if (checkCount(k) > 0) dates[k] = 1; });
    const keys = Object.keys(dates).sort().reverse();
    if (!keys.length) return '<section class="group" style="padding:16px"><p class="muted">Logged days show up here.</p></section>';
    return '<section class="group">' + keys.map(k => {
      const tags = tagsOn(k);
      const marks = CHECK3.map(x => '<i class="' + (checkOn(k, x.id) ? 'on' : '') + '">' + (x.id === 'steps' ? 'Steps' : x.label) + '</i>').join('');
      return '<button class="histrow" data-a="jumpDay" data-date="' + k + '"><span class="grow"><b>' + esc(shortDate(k)) + '</b><small>' + esc(tags.join(' · ') || 'No activity') + '</small><span class="marks">' + marks + '</span></span><span class="scorepill">' + dayScore(k) + '</span></button>';
    }).join('') + '</section>';
  }
  function viewProgress() {
    const k = AF.today();
    const roll = rollStats(k);
    const ws = AF.weekStart(k), we = AF.addDays(ws, 6);
    const liftDays = {};
    (S.workouts || []).forEach(w => {
      if (!w || !w.endedAt || w.date < ws || w.date > we) return;
      if (tagOf(w) === 'workout') liftDays[w.date] = 1;
    });
    const lifts = Object.keys(liftDays).length;
    let h = '<header class="top"><h1>HISTORY</h1></header>';
    h += '<div class="stats"><div class="stat"><b>' + roll.won + '</b><span>DAYS WON</span></div><div class="stat"><b>' + lifts + '/4</b><span>THIS WEEK</span></div></div>';
    h += '<h2>Consistency</h2>' + heatMonth(k);
    h += '<h2>History</h2>' + recentDays();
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
  function paintSheet() {
    const root = $('#sheet');
    if (UI.mode !== 'dates') {
      root.classList.remove('on');
      root.innerHTML = '';
      document.body.classList.remove('sheet-open');
      return;
    }
    root.classList.add('on');
    document.body.classList.add('sheet-open');
    root.innerHTML = '<div class="backdrop" data-a="navBack"></div><div class="sheet" role="dialog"><div class="grab"></div><button class="back" data-a="navBack">‹ Back</button>' + datesHTML() + '</div>';
    if (!navApplying && (!history.state || history.state.mode !== 'dates')) history.pushState(snapshot(), '');
  }
  function snapshot() { return { af: 1, tab: UI.tab, mode: UI.mode || null, logDate: UI.logDate || null }; }
  function goBack() {
    if (history.state && history.state.af) history.back();
    else { UI.mode = null; render(); }
  }
  function selectDay(k) {
    if (!k || k > AF.today()) return;
    UI.logDate = k === AF.today() ? null : k;
    UI.note = '';
    UI.tab = 'today';
    UI.mode = null;
    const end = stripEnd();
    if (k < AF.addDays(end, -6) || k > end) UI.stripEnd = AF.addDays(k, 6) > AF.today() ? AF.today() : AF.addDays(k, 6);
    render();
  }
  function toggleTag(k, tag, forceOn) {
    if (!k || k > AF.today()) return;
    const pill = PILLS.find(p => p.id === tag);
    if (!pill) return;
    const noteEl = document.getElementById('dayNote');
    if (noteEl) UI.note = noteEl.value;
    const hits = logsOn(k).filter(w => tagOf(w) === tag);
    if (hits.length && !forceOn) {
      const ids = {};
      hits.forEach(w => { ids[w.id] = 1; });
      S.workouts = (S.workouts || []).filter(w => !ids[w.id]);
    } else if (!hits.length) {
      S.workouts = S.workouts || [];
      S.workouts.push({
        id: AF.uid(), date: k, endedAt: Date.now(), startedAt: Date.now(),
        title: pill.label, kind: pill.lift ? 'lift' : 'active', code: pill.lift ? tag.toUpperCase() : 'ACT',
        place: pill.lift ? 'crunch' : 'off', activity: pill.lift ? null : tag, tag: tag,
        note: (UI.note || '').trim(), exercises: [],
      });
    }
    syncWorkout(k);
    saveStore();
    haptic(12);
    render();
  }
  const actions = {
    tab(el) {
      UI.mode = null;
      UI.tab = el.dataset.tab;
      if (el.dataset.tab === 'today' && !UI.logDate) UI.stripEnd = null;
      if (!navApplying) history.pushState(snapshot(), '');
      render();
    },
    navBack() { goBack(); },
    pickDay(el) { selectDay(el.dataset.date); },
    jumpDay(el) {
      selectDay(el.dataset.date);
      if (!navApplying) history.pushState(snapshot(), '');
    },
    stripNav(el) {
      const next = AF.addDays(stripEnd(), +el.dataset.n);
      UI.stripEnd = next > AF.today() ? AF.today() : next;
      render();
    },
    pickDate() { UI.dateCursor = viewDate(); UI.mode = 'dates'; paintSheet(); if (!navApplying) history.pushState(snapshot(), ''); },
    dateNav(el) {
      const d = AF.pkey(UI.dateCursor || viewDate());
      d.setMonth(d.getMonth() + (+el.dataset.n));
      UI.dateCursor = AF.dkey(d);
      paintSheet();
    },
    setDate(el) { selectDay(el.dataset.date); },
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
    toggleTag(el) { toggleTag(el.dataset.date || viewDate(), el.dataset.tag, false); },
    logTag(el) {
      toggleTag(viewDate(), el.dataset.tag || 'workout', true);
      toast('Workout logged');
    },
    saveCustom() {
      const k = viewDate();
      const name = ((document.getElementById('customAct') || {}).value || '').trim();
      if (!name) { toast('Type the activity'); return; }
      const known = PILLS.find(p => p.label.toLowerCase() === name.toLowerCase());
      UI.customName = '';
      if (known) { toggleTag(k, known.id, true); return; }
      S.workouts = S.workouts || [];
      S.workouts.push({
        id: AF.uid(), date: k, endedAt: Date.now(), startedAt: Date.now(),
        title: name, kind: 'active', code: 'ACT', place: 'off', activity: 'other', tag: 'custom',
        note: '', exercises: [],
      });
      syncWorkout(k);
      saveStore();
      haptic(12);
      render();
    },
    removeLog(el) {
      const w = (S.workouts || []).find(x => x.id === el.dataset.id);
      if (!w) return;
      S.workouts = S.workouts.filter(x => x.id !== w.id);
      syncWorkout(w.date);
      saveStore();
      haptic(10);
      render();
    },
    toggleSplit(el) { UI.openCode = el.dataset.code; render(); },
    backToday() { UI.logDate = null; UI.stripEnd = null; UI.tab = 'today'; render(); },
  };
  document.body.addEventListener('click', ev => {
    const t = ev.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const fn = actions[t.dataset.a];
    if (fn) fn(t);
  });
  document.body.addEventListener('input', ev => {
    if (ev.target && ev.target.id === 'customAct') UI.customName = ev.target.value;
  });
  document.body.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' && ev.target && ev.target.id === 'customAct') {
      ev.preventDefault();
      actions.saveCustom();
    }
  });
  function render() {
    const y = window.scrollY;
    const view = $('#view');
    view.innerHTML = UI.tab === 'train' ? viewTrain() : UI.tab === 'progress' ? viewProgress() : viewToday();
    window.scrollTo(0, UI.tab === view._tab ? y : 0);
    view._tab = UI.tab;
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === UI.tab));
    paintSheet();
  }
  function boot() {
    const q = new URLSearchParams(location.search).get('date');
    if (q) AF.setToday(q);
    const loaded = AF.load(localStorage);
    S = loaded.S; PE = loaded.PE;
    if (!Array.isArray(S.workouts)) S.workouts = [];
    render();
    if (!history.state || !history.state.af) history.replaceState(snapshot(), '');
    window.addEventListener('popstate', e => {
      if (!e.state || !e.state.af) { history.pushState(snapshot(), ''); return; }
      navApplying = true;
      UI.tab = e.state.tab || 'today';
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
      if ((swipe.edge && dx > 72 && Math.abs(dx) > Math.abs(dy)) || (swipe.sheet && dy > 90 && dy > Math.abs(dx))) goBack();
      swipe = null;
    }, { passive: true });
    const nosw = new URLSearchParams(location.search).get('nosw') === '1';
    if ('serviceWorker' in navigator && location.protocol !== 'file:' && !nosw) {
      const had = !!navigator.serviceWorker.controller;
      let once = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (had && !once) { once = true; location.reload(); }
      });
      window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
    }
  }
  boot();
})();
