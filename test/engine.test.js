'use strict';
const assert = require('assert');
const AF = require('../js/engine.js');

function mem() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
  };
}

function sets(w, r, n) {
  return Array.from({ length: n }, () => ({ w: w, r: r, done: true }));
}

const food = { log: { '2026-11-01': [{ name: 'keep me', kcal: 400 }] }, custom: [{ id: 'c1' }] };
const verse = { seen: [3, 9], favs: ['a'] };
const rawStore = {
  v: 5,
  settings: { name: 'Christopher Bush', units: { w: 'lb' }, kcal: 2550, protein: 190, habits: [{ id: 'bible' }] },
  workouts: [{
    id: 'old-bench', date: '2026-11-02', sessionKey: '2026-11-02:UA', title: 'Upper A', kind: 'lift',
    startedAt: 1, endedAt: 2,
    exercises: [{ ex: 'flat_bench', reps: [5, 8], planned: 3, sets: sets(135, 8, 3) }],
  }],
  food: food,
  verse: verse,
  devo: { journal: { '2026-11-01': 'keep' } },
  habitLog: { '2026-11-01': { protein: true } },
  active: null,
};
const rawPlan = { v: 1, rules: [{ id: 'keep-rule', type: 'day', spec: { t: 'rest' } }], customSess: { mine: { title: 'Old session' } }, customEx: { mine: { n: 'My lift', m: 'Chest' } } };

const store = mem();
store.setItem(AF.STORE_KEY, JSON.stringify(rawStore));
store.setItem(AF.PLAN_KEY, JSON.stringify(rawPlan));
const loaded = AF.load(store);
const S = loaded.S, PE = loaded.PE;

assert.strictEqual(S.food.log['2026-11-01'][0].name, 'keep me', 'food log kept');
assert.strictEqual(S.verse.seen.length, 2, 'verses kept');
assert.strictEqual(S.devo.journal['2026-11-01'], 'keep', 'devotional kept');
assert.strictEqual(S.habitLog['2026-11-01'].protein, true, 'habits kept');
assert.strictEqual(S.workouts[0].id, 'old-bench', 'workouts kept');
assert.strictEqual(S.workouts.length, 1);
assert.strictEqual(S.settings.kcal, 2550, 'old settings kept');
assert.strictEqual(S.v, 6);
assert.ok(S.fit3 && S.fit3.crunch);
assert.strictEqual(PE.rules[0].id, 'keep-rule', 'plan rules kept');
assert.strictEqual(PE.customSess.mine.title, 'Old session');
assert.strictEqual(PE.customEx.mine.n, 'My lift');
assert.ok(PE.fit && PE.fit.template.length === 7, 'default week seeded');
assert.ok(store.getItem(AF.PLAN_KEY + '.backup-pre-fit'), 'plan backed up before fit was added');
const backup = JSON.parse(store.getItem(AF.PLAN_KEY + '.backup-pre-fit'));
assert.ok(!backup.fit, 'backup is the pre-fit plan');
assert.strictEqual(backup.rules[0].id, 'keep-rule');
assert.ok(store.getItem(AF.STORE_KEY + '.backup-v2.9'), 'store backed up');
const savedPlan = JSON.parse(store.getItem(AF.PLAN_KEY));
assert.strictEqual(savedPlan.rules[0].id, 'keep-rule', 'saved plan still has rules');
assert.strictEqual(savedPlan.customEx.mine.n, 'My lift');

const again = AF.load(store);
assert.strictEqual(again.PE.fit.template[0].title, 'Push');
const backupOnce = store.getItem(AF.PLAN_KEY + '.backup-pre-fit');
AF.load(store);
assert.strictEqual(store.getItem(AF.PLAN_KEY + '.backup-pre-fit'), backupOnce, 'backup is not overwritten');

// Re-run backup idempotence with a listing store.
function mem2() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
    keys: () => [...m.keys()],
  };
}
const st = mem2();
st.setItem(AF.STORE_KEY, JSON.stringify(rawStore));
st.setItem(AF.PLAN_KEY, JSON.stringify(rawPlan));
AF.load(st);
AF.load(st);
const planBackups = st.keys().filter(k => k.indexOf('.backup-pre-fit') >= 0);
assert.strictEqual(planBackups.length, 1);
const storeBackups = st.keys().filter(k => k.indexOf('.backup-v2.9') >= 0);
assert.strictEqual(storeBackups.length, 1);
assert.strictEqual(JSON.parse(st.getItem(AF.STORE_KEY)).food.log['2026-11-01'][0].kcal, 400, 'original store key not rewritten on load');

assert.strictEqual(AF.dowMon('2026-11-08'), 6, 'Nov 8 2026 is Sunday');
assert.strictEqual(AF.dowMon('2026-11-09'), 0, 'Nov 9 2026 is Monday');
assert.strictEqual(AF.weekStart('2026-11-08'), '2026-11-02');

const week = AF.defaultWeek();
assert.strictEqual(AF.CRUNCH_GOAL, 4);
assert.strictEqual(week[0].items[0].id, 'flat_bench');
assert.deepStrictEqual([week[0].items[0].sets, week[0].items[0].lo, week[0].items[0].hi], [3, 5, 8]);
assert.deepStrictEqual(week.map(d => d.code), ['PUSH', 'PULL', 'REST', 'LEGS', 'ARMS', 'OFF', 'ACT']);
assert.deepStrictEqual(week.map(d => d.title), ['Push', 'Pull', 'Rest', 'Legs', 'Arms', 'Rest', 'Active']);
const legIds = week[3].items.map(it => it.id);
assert.deepStrictEqual(legIds, ['trap_bar_jump', 'trap_bar_dl', 'bulgarian_split', 'cossack_squat', 'copenhagen', 'couch_stretch', 'hip_9090', 'deep_squat_hold', 'frog_stretch']);
assert.ok(legIds.indexOf('lateral_bound') < 0 && legIds.indexOf('sprint') < 0, 'lateral bound and sprints stay out of the template');
assert.ok(AF.LIB.lateral_bound && AF.LIB.sprint && AF.LIB.box_jump, 'turf and plyo stay in the library');
assert.deepStrictEqual([week[3].items[0].sets, week[3].items[0].lo, week[3].items[0].hi], [3, 3, 3]);
assert.ok(/max intent/i.test(AF.LIB.trap_bar_jump.cue));
assert.deepStrictEqual([week[3].items[1].sets, week[3].items[1].lo, week[3].items[1].hi], [4, 5, 5]);
assert.ok(AF.LIB.trap_bar_dl.rest >= 120 && AF.LIB.trap_bar_dl.rest <= 180);
assert.ok(AF.LIB.trap_bar_dl.alts.indexOf('leg_press') >= 0);
assert.strictEqual(week[3].items[2].mode, 'side');
assert.deepStrictEqual([week[3].items[2].sets, week[3].items[2].lo, week[3].items[2].side], [3, 6, '/leg']);
assert.strictEqual(AF.LIB.bulgarian_split.rest, 90);
assert.ok(AF.LIB.bulgarian_split.alts.indexOf('step_up') >= 0);
assert.strictEqual(AF.LIB.cossack_squat.m, 'Legs/Adductors');
assert.strictEqual(week[3].items[3].mode, 'side');
assert.deepStrictEqual([week[3].items[3].sets, week[3].items[3].lo, week[3].items[3].side], [2, 6, '/side']);
assert.ok(!AF.LIB.cossack_squat.nowt, 'cossack uses a light dumbbell');
assert.strictEqual(week[3].items[4].mode, 'hold');
assert.deepStrictEqual([week[3].items[4].sets, week[3].items[4].lo], [2, 20]);
assert.ok(AF.LIB.copenhagen.alts.indexOf('lateral_step_up') >= 0);
assert.strictEqual(week[3].items[5].section, 'Mobility finisher');
assert.strictEqual(week[3].items[5].sectionNote, '5–8 min');
assert.strictEqual(week[3].items[5].mode, 'check');
assert.strictEqual(AF.prescript(week[3].items[0], 'lb', {}), '3×3');
assert.strictEqual(AF.prescript(week[3].items[1], 'lb', {}), '4×5');
assert.strictEqual(AF.prescript(week[3].items[2], 'lb', {}), '3×6/leg');
assert.strictEqual(AF.prescript(week[3].items[3], 'lb', {}), '2×6/side');
assert.strictEqual(AF.prescript(week[3].items[4], 'lb', {}), '2×20s/side');
assert.strictEqual(AF.prescript(week[3].items[5], 'lb', {}), '45s/side');
assert.strictEqual(AF.prescript(week[3].items[6], 'lb', {}), '8 total');
assert.strictEqual(AF.prescript(week[3].items[7], 'lb', {}), '1 min');
assert.strictEqual(AF.prescript(week[3].items[8], 'lb', {}), '1 min');
assert.ok(!AF.KNEE_BAN.trap_bar_dl && !AF.KNEE_BAN.bulgarian_split && !AF.KNEE_BAN.cossack_squat && !AF.KNEE_BAN.step_up);
const legDay = week[3];
assert.ok(AF.alternatives('trap_bar_dl', legDay, {}).indexOf('leg_press') >= 0);
assert.ok(AF.alternatives('bulgarian_split', legDay, {}).indexOf('step_up') >= 0);
assert.ok(AF.alternatives('copenhagen', legDay, {}).indexOf('lateral_step_up') >= 0);
assert.ok(AF.libraryGroups(legDay).some(g => g.m === 'Legs/Adductors' && g.ids.indexOf('cossack_squat') >= 0));
const jumpFill = AF.prefill(week[3].items[0], null, 'lb', {});
assert.strictEqual(jumpFill.sets.length, 3);
assert.strictEqual(jumpFill.sets[0].r, 3);
const splitFill = AF.prefill(week[3].items[2], { date: '2026-11-01', end: 1, sets: [{ w: 40, r: 6, done: true }, { w: 40, r: 6, done: true }, { w: 40, r: 6, done: true }] }, 'lb', {});
assert.strictEqual(splitFill.sets.length, 3);
assert.strictEqual(splitFill.sets[0].w, 40);
const holdFill = AF.prefill(week[3].items[4], null, 'lb', {});
assert.strictEqual(holdFill.sets.length, 2);
assert.strictEqual(holdFill.sets[0].r, 20);
assert.strictEqual(holdFill.sets[0].w, null);
const tickFill = AF.prefill(week[3].items[5], null, 'lb', {});
assert.strictEqual(tickFill.sets.length, 1);
assert.strictEqual(tickFill.sets[0].w, null);
assert.strictEqual(week[1].items[0].id, 'lat_pulldown');
assert.ok(AF.LIB.lat_pulldown.alts.indexOf('assisted_pullup') >= 0);
assert.strictEqual(week[4].items[0].id, 'ez_curl');
assert.strictEqual(week[4].items[1].id, 'close_grip_bench');
assert.deepStrictEqual([week[4].items[5].sets, week[4].items[5].lo], [2, 15]);
assert.strictEqual(week[2].kind, 'rest');
assert.strictEqual(week[5].kind, 'rest');
assert.strictEqual(week[6].kind, 'active');
assert.strictEqual(week[6].place, 'off');
['PUSH', 'PULL', 'LEGS', 'ARMS'].forEach(code => assert.strictEqual(week.find(d => d.code === code).place, 'crunch'));

const ohioPlan = AF.migratePlan({});
const ohioRaw = JSON.stringify(ohioPlan);
assert.strictEqual(AF.dayFor(ohioPlan, '2026-12-22').title, 'Pull');
assert.strictEqual(AF.ohioBanner('2026-12-22'), true);
assert.strictEqual(AF.dayFor(ohioPlan, '2026-12-23').title, 'Travel / Active');
assert.strictEqual(AF.dayFor(ohioPlan, '2026-12-23').kind, 'active');
assert.ok(/basement treadmill/.test(AF.dayFor(ohioPlan, '2026-12-23').note));
assert.strictEqual(AF.ohioMeta('2026-12-24').walkMin, 30);
assert.strictEqual(AF.dayFor(ohioPlan, '2026-12-24').title, 'Treadmill Walk');
assert.strictEqual(AF.dayFor(ohioPlan, '2026-12-25').title, 'Christmas Walk');
assert.strictEqual(AF.dayFor(ohioPlan, '2026-12-26').code, 'PUSH');
assert.ok(/Gym 1 of 3/.test(AF.dayFor(ohioPlan, '2026-12-26').note));
assert.strictEqual(AF.dayFor(ohioPlan, '2026-12-27').code, 'PULL');
assert.ok(/2 extra sets of DB Curls/.test(AF.dayFor(ohioPlan, '2026-12-27').note));
assert.strictEqual(AF.dayFor(ohioPlan, '2026-12-27').items.find(it => it.id === 'db_curl').sets, 4);
assert.strictEqual(AF.dayFor(ohioPlan, '2026-12-28').code, 'LEGS');
assert.strictEqual(AF.dayFor(ohioPlan, '2026-12-28').items[0].id, 'trap_bar_jump');
assert.ok(/Gym 3 of 3/.test(AF.dayFor(ohioPlan, '2026-12-28').note));
assert.strictEqual(AF.dayFor(ohioPlan, '2026-12-29').title, 'Travel Home / Active');
assert.strictEqual(AF.dayFor(ohioPlan, '2026-12-30').title, 'Rest');
assert.strictEqual(AF.dayFor(ohioPlan, '2026-12-30').code, 'REST');
assert.strictEqual(AF.dayFor(ohioPlan, '2027-01-04').title, 'Push');
assert.strictEqual(AF.ohioBanner('2026-12-30'), false);
assert.strictEqual(AF.bibleReading('2026-12-23'), 'Luke 1:26–56');
assert.strictEqual(AF.bibleReading('2026-12-24'), 'Isaiah 9:1–7 & Matt 1:18–25');
assert.strictEqual(AF.bibleReading('2026-12-25'), 'Luke 2:1–20');
assert.strictEqual(AF.bibleReading('2026-12-26'), 'Proverbs 3:1–12');
assert.strictEqual(AF.bibleReading('2026-12-27'), 'Philippians 3:12–16');
assert.strictEqual(AF.bibleReading('2026-12-28'), 'Joshua 1:1–9');
assert.strictEqual(AF.bibleReading('2026-12-29'), 'Psalm 90:12–17 & Prov 16:1–9');
assert.strictEqual(AF.bibleReading('2026-12-30'), 'Psalm 1');
assert.strictEqual(AF.bibleReading('2026-12-31'), 'Psalm 121');
assert.strictEqual(AF.bibleReading('2027-01-01'), 'Proverbs 1');
assert.strictEqual(AF.bibleReading('2027-01-31'), 'Proverbs 31');
assert.strictEqual(AF.bibleReading('2027-02-02'), 'Proverbs 2');
assert.deepStrictEqual([0, 1, 2, 3].map(AF.scoreFromCount), [0, 33, 67, 100]);
const scores = { '2026-12-23': 100, '2026-12-24': 67, '2026-12-25': 0 };
const scoreOf = k => scores[k] || 0;
assert.strictEqual(AF.rollAverage('2026-12-25', 7, '2026-12-23', scoreOf), Math.round((100 + 67 + 0) / 3));
assert.strictEqual(AF.rollAverage('2026-12-25', 7, null, scoreOf), 0);
assert.strictEqual(AF.daysWon('2026-12-23', '2026-12-25', scoreOf), 1);
assert.strictEqual(AF.rollAverage('2026-12-30', 7, '2026-12-23', scoreOf), Math.round(67 / 7));
assert.strictEqual(JSON.stringify(ohioPlan), ohioRaw, 'Ohio week does not rewrite the saved plan');

const fresh = AF.migratePlan({});
assert.strictEqual(fresh.fit.v, 2);
assert.strictEqual(AF.dayFor(fresh, '2026-11-09').title, 'Push');
assert.strictEqual(AF.dayFor(fresh, '2026-11-16').title, 'Push');
assert.strictEqual(AF.dayFor(fresh, '2026-11-08').kind, 'active');
assert.strictEqual(AF.dayFor(fresh, '2026-11-11').kind, 'rest');
assert.strictEqual(AF.dayFor(fresh, '2026-11-12').title, 'Legs');
assert.strictEqual(AF.dayFor(fresh, '2026-11-13').title, 'Arms');

const last = { date: '2026-11-02', end: 2, sets: sets(135, 8, 3) };
const sug = AF.suggest({ id: 'flat_bench', sets: 3, lo: 5, hi: 8, mode: 'sets' }, last, 'lb', fresh);
assert.ok(sug && Math.abs(sug.w - 140) < 0.01, 'bench +5 lb');
assert.ok(/5 lb/.test(sug.text));
const small = AF.suggest({ id: 'lateral_raise', sets: 2, lo: 10, hi: 15, mode: 'sets' }, { date: '2026-11-02', end: 2, sets: sets(15, 15, 2) }, 'lb', fresh);
assert.ok(small && Math.abs(small.w - 17.5) < 0.01, 'lateral +2.5 lb');
assert.strictEqual(AF.suggest({ id: 'flat_bench', sets: 3, lo: 5, hi: 8, mode: 'sets' }, { date: '2026-11-02', end: 2, sets: sets(135, 7, 3) }, 'lb', fresh), null);
assert.strictEqual(AF.suggest({ id: 'flat_bench', sets: 3, lo: 5, hi: 8, mode: 'sets' }, { date: '2026-11-02', end: 2, sets: sets(135, 8, 2) }, 'lb', fresh), null);

const hist = [
  { id: 'a', date: '2026-10-26', endedAt: 1, exercises: [{ ex: 'flat_bench', sets: sets(125, 5, 3) }] },
  { id: 'b', date: '2026-11-02', endedAt: 2, exercises: [{ ex: 'flat_bench', sets: [{ w: 135, r: 8, done: true }, { w: 130, r: 8, done: true }] }] },
];
const series = AF.topSeries(hist, 'flat_bench');
assert.deepStrictEqual(series.map(p => p.w), [125, 135]);
assert.strictEqual(AF.lastPerf(hist, 'flat_bench').date, '2026-11-02');

const crunchStore = {
  workouts: [
    { date: '2026-11-02', endedAt: 1, kind: 'lift', title: 'Upper A', place: 'crunch' },
    { date: '2026-11-02', endedAt: 2, kind: 'lift', title: 'Extra', place: 'crunch' },
    { date: '2026-11-03', endedAt: 1, kind: 'lift', title: 'Lower A', place: 'crunch' },
    { date: '2026-11-08', endedAt: 1, kind: 'hockey', title: 'Hockey', place: 'off' },
    { date: '2026-11-06', endedAt: 1, kind: 'cardio', title: 'Run' },
  ],
  fit3: { crunch: { '2026-11-07': true, '2026-11-03': false } },
};
const days = AF.crunchSet(crunchStore, '2026-11-02');
assert.ok(days.has('2026-11-02'));
assert.ok(!days.has('2026-11-03'), 'explicit false removes an inferred visit');
assert.ok(days.has('2026-11-07'));
assert.ok(!days.has('2026-11-08'), 'hockey is not a Crunch visit');
assert.strictEqual(days.size, 2);

AF.swapDays(fresh, '2026-11-09', '2026-11-10', false);
assert.strictEqual(AF.dayFor(fresh, '2026-11-09').code, 'PULL');
assert.strictEqual(AF.dayFor(fresh, '2026-11-10').code, 'PUSH');
assert.strictEqual(fresh.fit.template[0].code, 'PUSH', 'this-week swap does not change the template');
assert.strictEqual(AF.dayFor(fresh, '2026-11-16').code, 'PUSH', 'next Monday still Push');

const kept = JSON.parse(JSON.stringify(S));
kept.workouts.push({ id: 'new', date: '2026-11-09', endedAt: 9, title: 'Upper A', kind: 'lift', place: 'crunch', exercises: [] });
const round = JSON.parse(JSON.stringify(kept));
assert.strictEqual(round.food.log['2026-11-01'][0].name, 'keep me');
assert.strictEqual(round.workouts.length, 2);

const alts = AF.alternatives('db_rdl', { code: 'LEGS' }, fresh);
assert.ok(alts.indexOf('hip_hinge') >= 0);
assert.ok(!alts.some(id => AF.KNEE_BAN[id]), 'lower-day swaps skip squats, deadlifts, and lunges');

const habitsIn = {
  v: 5,
  settings: {
    habits: [
      { id: 'protein', label: '180 g protein', ic: '🥩' },
      { id: 'water', label: 'Water', ic: '💧' },
      { id: 'noalc', label: 'No alcohol', ic: '🚫' },
      { id: 'sleep', label: '8h sleep', ic: '😴' },
    ],
    nn: ['protein', 'noalc', 'water'],
  },
  habitLog: { '2026-11-01': { protein: true, noalc: true, water: true }, '2026-11-02': { noalc: true } },
  workouts: [],
  food: { log: { keep: true } },
};
const habitsOut = AF.migrateStore(JSON.parse(JSON.stringify(habitsIn)));
assert.deepStrictEqual(habitsOut.settings.habits.map(h => h.label), ['Track macros', 'Water', '8h sleep']);
assert.strictEqual(habitsOut.settings.habits[0].id, 'protein');
assert.strictEqual(habitsOut.settings.habits[0].ic, '🥩');
assert.strictEqual(habitsOut.habitLog['2026-11-01'].protein, true, 'protein checks stay on the same id');
assert.strictEqual(habitsOut.habitLog['2026-11-01'].noalc, true, 'alcohol history is kept, just not shown');
assert.strictEqual(habitsOut.habitLog['2026-11-02'].noalc, true);
assert.ok(!habitsOut.settings.nn.includes('noalc'));
assert.strictEqual(habitsOut.food.log.keep, true);
const againHabits = AF.migrateStore(JSON.parse(JSON.stringify(habitsOut)));
assert.deepStrictEqual(againHabits.settings.habits.map(h => h.label), ['Track macros', 'Water', '8h sleep']);

const hidden = AF.migrateStore({
  v: 5,
  settings: { habits: [{ id: 'water', label: 'Water' }, { id: 'noalc', label: 'No alcohol' }] },
  v28: { hiddenHabits: [{ id: 'protein', label: 'Protein 190g', ic: '🥩', at: 0 }] },
  habitLog: { '2026-10-28': { protein: true } },
  workouts: [],
});
assert.strictEqual(hidden.settings.habits[0].label, 'Track macros');
assert.strictEqual(hidden.settings.habits[0].id, 'protein');
assert.ok(!hidden.settings.habits.some(h => /alcohol/i.test(h.label)));
assert.strictEqual(hidden.habitLog['2026-10-28'].protein, true);

const oldPlan = {
  v: 1,
  rules: [{ id: 'keep-rule', type: 'day' }],
  customSess: { mine: { title: 'Old session' } },
  customEx: { mine: { n: 'My lift', m: 'Chest' } },
  fit: {
    v: 1,
    template: [
      { kind: 'lift', code: 'UA', title: 'Upper A', place: 'crunch', items: [{ id: 'flat_bench', sets: 3, lo: 5, hi: 8 }], optional: [] },
      { kind: 'lift', code: 'LA', title: 'Lower A', place: 'crunch', items: [{ id: 'leg_press', sets: 3, lo: 8, hi: 12 }], optional: [] },
      { kind: 'recovery', code: 'REC', title: 'Easy recovery', place: 'crunch', items: [], optional: [] },
      { kind: 'lift', code: 'UB', title: 'Upper B', place: 'crunch', items: [{ id: 'incline_db', sets: 3, lo: 6, hi: 10 }], optional: [] },
      { kind: 'lift', code: 'LB', title: 'Lower B', place: 'crunch', items: [{ id: 'hip_thrust', sets: 2, lo: 6, hi: 10 }], optional: [] },
      { kind: 'rest', code: 'REST', title: 'Rest', place: null, items: [], optional: [] },
      { kind: 'hockey', code: 'HK', title: 'Hockey', place: 'off', items: [], optional: [] },
    ],
    weeks: { '2026-11-09': { '0': { kind: 'lift', code: 'UA', title: 'Custom Monday', place: 'crunch', items: [{ id: 'flat_bench', sets: 4, lo: 5, hi: 8 }], optional: [] } } },
  },
};
const workoutsBefore = [{ id: 'logged', date: '2026-11-02', endedAt: 4, title: 'Upper A', kind: 'lift', exercises: [{ ex: 'flat_bench', sets: [{ w: 135, r: 8, done: true }] }] }];
const migStore = mem2();
migStore.setItem(AF.STORE_KEY, JSON.stringify({ v: 6, workouts: workoutsBefore, settings: { name: 'Christopher' }, food: { log: { keep: 1 } } }));
migStore.setItem(AF.PLAN_KEY, JSON.stringify(oldPlan));
const migrated = AF.load(migStore);
assert.strictEqual(migrated.PE.fit.template[0].title, 'Push');
assert.strictEqual(migrated.PE.fit.v, 2);
assert.deepStrictEqual(migrated.PE.fit.weeks, {});
assert.strictEqual(migrated.PE.fit.previous.template[0].title, 'Upper A');
assert.strictEqual(migrated.PE.fit.previous.weeks['2026-11-09']['0'].title, 'Custom Monday');
assert.strictEqual(migrated.PE.rules[0].id, 'keep-rule');
assert.strictEqual(migrated.PE.customSess.mine.title, 'Old session');
assert.strictEqual(migrated.S.workouts.length, 1);
assert.strictEqual(migrated.S.workouts[0].id, 'logged');
assert.strictEqual(migrated.S.food.log.keep, 1);
const savedPpl = JSON.parse(migStore.getItem(AF.PLAN_KEY));
assert.strictEqual(savedPpl.fit.template[0].code, 'PUSH');
assert.ok(migStore.getItem(AF.PLAN_KEY + '.backup-pre-ppl'));
const pplBackup = JSON.parse(migStore.getItem(AF.PLAN_KEY + '.backup-pre-ppl'));
assert.strictEqual(pplBackup.fit.template[0].title, 'Upper A');
assert.strictEqual(JSON.parse(migStore.getItem(AF.STORE_KEY)).workouts[0].exercises[0].sets[0].w, 135);
AF.load(migStore);
assert.strictEqual(migStore.keys().filter(k => k.indexOf('.backup-pre-ppl') >= 0).length, 1);
assert.ok(!AF.countsAsCrunch({ endedAt: 1, kind: 'active', title: 'Hockey', place: 'off' }));
assert.ok(AF.countsAsCrunch({ endedAt: 1, kind: 'lift', title: 'Push', place: 'crunch' }));

const benchAlts = AF.alternatives('flat_bench', { code: 'PUSH' }, AF.migratePlan({}));
['flat_db_press', 'machine_chest', 'smith_bench'].forEach(id => assert.ok(benchAlts.indexOf(id) >= 0, id));
assert.strictEqual(AF.chicagoKey(new Date('2026-11-24T04:30:00Z')), '2026-11-23');
assert.strictEqual(AF.chicagoKey(new Date('2026-11-24T18:00:00Z')), '2026-11-24');

const dated = [
  { date: '2026-11-20', endedAt: 2, exercises: [{ ex: 'flat_bench', sets: [{ w: 100, r: 8, done: true }] }] },
  { date: '2026-11-27', endedAt: 3, exercises: [{ ex: 'flat_bench', sets: [{ w: 140, r: 8, done: true }] }] },
];
assert.strictEqual(AF.lastPerf(dated, 'flat_bench', '2026-11-24').date, '2026-11-20');
assert.strictEqual(AF.lastPerf(dated, 'flat_bench', '2026-11-27').sets[0].w, 140);
const keptHabits = AF.migrateStore({ v: 6, workouts: [{ id: 'keep', date: '2026-11-01', endedAt: 1 }], habitLog: { '2026-11-01': { protein: true, noalc: true } }, settings: { habits: [{ id: 'water', label: 'Water' }] } });
assert.strictEqual(keptHabits.workouts[0].id, 'keep');
assert.strictEqual(keptHabits.habitLog['2026-11-01'].noalc, true);
assert.ok(keptHabits.checks && typeof keptHabits.checks === 'object');

const oldLegsStore = JSON.stringify({
  v: 6,
  workouts: [{ id: 'hist', date: '2026-11-05', endedAt: 9, exercises: [{ ex: 'leg_press', sets: [{ w: 200, r: 10, done: true }] }] }],
  settings: { name: 'Christopher' },
  habitLog: { '2026-11-05': { protein: true } },
});
const oldLegsPlan = AF.migratePlan({});
oldLegsPlan.fit.template[3] = {
  kind: 'lift', code: 'LEGS', title: 'Legs', place: 'crunch', note: 'custom', optional: [],
  items: [{ id: 'hip_thrust', sets: 4, lo: 8, hi: 8, mode: 'sets', w: null }],
};
oldLegsPlan.fit.weeks['2026-11-30'] = { '3': { kind: 'lift', code: 'LEGS', title: 'Legs', place: 'crunch', note: '', optional: [], items: [{ id: 'leg_press', sets: 3, lo: 10, hi: 10, mode: 'sets', w: null }] } };
oldLegsPlan.fit.template[0].items[0].lo = 4;
const legsMem = mem2();
legsMem.setItem(AF.STORE_KEY, oldLegsStore);
legsMem.setItem(AF.PLAN_KEY, JSON.stringify(oldLegsPlan));
const legsOut = AF.load(legsMem);
assert.deepStrictEqual(legsOut.PE.fit.template[3].items.map(it => it.id), ['trap_bar_jump', 'trap_bar_dl', 'bulgarian_split', 'cossack_squat', 'copenhagen', 'couch_stretch', 'hip_9090', 'deep_squat_hold', 'frog_stretch']);
assert.strictEqual(legsOut.PE.fit.weeks['2026-11-30']['3'].items[1].id, 'trap_bar_dl');
assert.strictEqual(legsOut.PE.fit.template[0].items[0].lo, 4, 'other days stay customized');
assert.strictEqual(legsOut.S.workouts[0].id, 'hist');
assert.strictEqual(legsMem.getItem(AF.STORE_KEY), oldLegsStore, 'logged history is not rewritten');
const legsBackup = JSON.parse(legsMem.getItem(AF.PLAN_KEY + '.backup-v3.4'));
assert.strictEqual(legsBackup.fit.template[3].items[0].id, 'hip_thrust');
const legsBackupRaw = legsMem.getItem(AF.PLAN_KEY + '.backup-v3.4');
const legsBackup35 = legsMem.getItem(AF.PLAN_KEY + '.backup-v3.5');
assert.strictEqual(JSON.parse(legsBackup35).fit.template[3].items[0].id, 'hip_thrust');
AF.load(legsMem);
assert.strictEqual(legsMem.getItem(AF.PLAN_KEY + '.backup-v3.4'), legsBackupRaw, 'legs backup is written once');
assert.strictEqual(legsMem.getItem(AF.PLAN_KEY + '.backup-v3.5'), legsBackup35, 'v3.5 backup is written once');

console.log('engine tests passed');
