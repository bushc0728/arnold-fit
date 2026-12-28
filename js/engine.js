/* Arnold Fit v3 — workout planner data.
   Reads arnoldfit.v1 and arnoldfit.plan.v1, adds fields, never deletes existing ones. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AF = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const STORE_KEY = 'arnoldfit.v1';
  const PLAN_KEY = 'arnoldfit.plan.v1';
  const CRUNCH_GOAL = 4;
  const RECOVERY_DAYS = 4;
  const RECOVERY_SKIP = { Cardio: 1, Mobility: 1, Other: 1, Power: 1 };
  const KNEE_BAN = { back_squat: 1, box_squat: 1, goblet_squat: 1, belt_squat: 1, split_squat: 1, reverse_lunge: 1, lunge: 1, rdl: 1, deadlift: 1, trap_rdl: 1 };

  const LIB = {
    flat_bench: { n: 'Barbell Bench Press', m: 'Chest', eq: 'Barbell', rest: 150, inc: 5, cue: 'Feet planted, bar to the lower chest, press back over the shoulders.', alts: ['flat_db_press', 'machine_chest', 'smith_bench', 'incline_db'] },
    smith_bench: { n: 'Smith Flat Press', m: 'Chest', eq: 'Smith machine', rest: 150, inc: 5, cue: 'Same path as bench, the bar stays on the rails.', alts: ['flat_bench', 'flat_db_press', 'machine_chest'] },
    incline_db: { n: 'Incline DB Press', m: 'Chest', eq: 'Dumbbells', rest: 150, inc: 5, cue: 'About 30 degrees. Deep stretch, then drive.', alts: ['flat_bench', 'machine_incline', 'pec_deck'] },
    machine_incline: { n: 'Machine Incline Press', m: 'Chest', eq: 'Machine', rest: 150, inc: 5, alts: ['incline_db', 'flat_bench'] },
    flat_db_press: { n: 'Flat DB Press', m: 'Chest', eq: 'Dumbbells', rest: 150, inc: 5, alts: ['flat_bench', 'machine_chest', 'smith_bench'] },
    machine_chest: { n: 'Machine Chest Press', m: 'Chest', eq: 'Machine', rest: 150, inc: 5, alts: ['flat_bench', 'flat_db_press', 'smith_bench'] },
    pec_deck: { n: 'Machine Chest Fly', m: 'Chest', eq: 'Machine', rest: 75, inc: 2.5, small: 1, cue: 'Soft elbows. Squeeze for a second.', alts: ['db_fly', 'incline_db'] },
    db_fly: { n: 'DB Fly', m: 'Chest', eq: 'Dumbbells', rest: 75, inc: 2.5, small: 1, alts: ['pec_deck'] },
    cs_row: { n: 'Chest-Supported Row', m: 'Back', eq: 'Machine', rest: 120, inc: 5, cue: 'Chest on the pad. Pull elbows toward your hips.', alts: ['cable_row', 'machine_row', 'db_row'] },
    cable_row: { n: 'Cable Row', m: 'Back', eq: 'Cable', rest: 120, inc: 5, cue: 'Tall chest. Pause at the squeeze.', alts: ['cs_row', 'machine_row', 'db_row'] },
    machine_row: { n: 'Machine Row', m: 'Back', eq: 'Machine', rest: 120, inc: 5, alts: ['cs_row', 'cable_row'] },
    db_row: { n: 'One-Arm DB Row', m: 'Back', eq: 'Dumbbells', rest: 120, inc: 5, alts: ['cs_row', 'cable_row'] },
    seal_row: { n: 'Seal Row', m: 'Back', eq: 'Barbell', rest: 120, inc: 5, alts: ['cs_row'] },
    lat_pulldown: { n: 'Lat Pulldown', m: 'Back', eq: 'Cable', rest: 120, inc: 5, cue: 'Chest up. Bar to the upper chest. Swap for an assisted pull-up if you want.', alts: ['assisted_pullup', 'pullup', 'neutral_pullup'] },
    pullup: { n: 'Pull-up or Assisted Pull-up', m: 'Back', eq: 'Bar', rest: 120, inc: 5, bw: 1, cue: '0 is bodyweight. Full hang, then chin over the bar.', alts: ['lat_pulldown', 'neutral_pullup', 'assisted_pullup'] },
    neutral_pullup: { n: 'Neutral-Grip Pull-up', m: 'Back', eq: 'Bar', rest: 120, inc: 5, bw: 1, alts: ['pullup', 'lat_pulldown'] },
    assisted_pullup: { n: 'Assisted Pull-up', m: 'Back', eq: 'Machine', rest: 120, inc: 5, cue: 'Log the assist if you want. Less assist is the win.', alts: ['pullup', 'lat_pulldown'] },
    single_pulldown: { n: 'Single-Arm Pulldown', m: 'Back', eq: 'Cable', rest: 90, inc: 5, alts: ['lat_pulldown'] },
    seated_db_press: { n: 'Seated DB Shoulder Press', m: 'Shoulders', eq: 'Dumbbells', rest: 120, inc: 5, cue: 'Back on the pad. Press slightly in front of your face.', alts: ['machine_press'] },
    machine_press: { n: 'Machine Shoulder Press', m: 'Shoulders', eq: 'Machine', rest: 120, inc: 5, alts: ['seated_db_press'] },
    lateral_raise: { n: 'Lateral Raise', m: 'Shoulders', eq: 'Dumbbells', rest: 60, inc: 2.5, small: 1, cue: 'Lead with the elbows. Stop at shoulder height.', alts: ['cable_lateral', 'machine_lateral'] },
    cable_lateral: { n: 'Cable Lateral Raise', m: 'Shoulders', eq: 'Cable', rest: 60, inc: 2.5, small: 1, alts: ['lateral_raise', 'machine_lateral'] },
    machine_lateral: { n: 'Machine Lateral Raise', m: 'Shoulders', eq: 'Machine', rest: 60, inc: 2.5, small: 1, alts: ['lateral_raise', 'cable_lateral'] },
    rear_delt_fly: { n: 'Rear Delt Fly', m: 'Rear delts', eq: 'Machine', rest: 60, inc: 2.5, small: 1, cue: 'Arms wide. Lead with the pinkies.', alts: ['face_pull', 'db_rear_fly'] },
    face_pull: { n: 'Face Pull', m: 'Rear delts', eq: 'Cable', rest: 60, inc: 2.5, small: 1, alts: ['rear_delt_fly', 'db_rear_fly'] },
    db_rear_fly: { n: 'DB Rear Delt Fly', m: 'Rear delts', eq: 'Dumbbells', rest: 60, inc: 2.5, small: 1, alts: ['rear_delt_fly', 'face_pull'] },
    db_curl: { n: 'DB Curl', m: 'Biceps', eq: 'Dumbbells', rest: 75, inc: 2.5, small: 1, cue: 'Supinate at the top. Lower slow.', alts: ['hammer_curl', 'ez_curl', 'cable_curl', 'incline_curl'] },
    hammer_curl: { n: 'Hammer Curl', m: 'Biceps', eq: 'Dumbbells', rest: 75, inc: 2.5, small: 1, cue: 'Neutral grip. No swing.', alts: ['db_curl', 'cable_curl'] },
    ez_curl: { n: 'EZ-Bar Curl', m: 'Biceps', eq: 'Barbell', rest: 75, inc: 5, alts: ['db_curl', 'cable_curl', 'incline_curl'] },
    cable_curl: { n: 'Cable Curl', m: 'Biceps', eq: 'Cable', rest: 75, inc: 2.5, small: 1, alts: ['db_curl', 'hammer_curl'] },
    incline_curl: { n: 'Incline DB Curl', m: 'Biceps', eq: 'Dumbbells', rest: 75, inc: 2.5, small: 1, alts: ['db_curl', 'hammer_curl', 'ez_curl'] },
    close_grip_bench: { n: 'Close-Grip Bench', m: 'Triceps', eq: 'Barbell', rest: 120, inc: 5, cue: 'Hands just inside shoulder width. Elbows tucked.', alts: ['pushdown', 'oh_triceps', 'dips'] },
    dips: { n: 'Dip Machine', m: 'Triceps', eq: 'Machine', rest: 90, inc: 5, alts: ['close_grip_bench', 'pushdown'] },
    wrist_curl: { n: 'Wrist Curl', m: 'Forearms', eq: 'Barbell', rest: 60, inc: 2.5, small: 1, cue: 'Forearms on your thighs. Curl the wrists only.', alts: [] },
    pushdown: { n: 'Triceps Pushdown', m: 'Triceps', eq: 'Cable', rest: 75, inc: 2.5, small: 1, cue: 'Elbows pinned. Full lockout.', alts: ['oh_triceps', 'oh_db_ext', 'close_grip_bench'] },
    oh_triceps: { n: 'Overhead Cable Triceps', m: 'Triceps', eq: 'Cable', rest: 75, inc: 2.5, small: 1, cue: 'Stretch behind the head, then lock out.', alts: ['pushdown', 'oh_db_ext', 'close_grip_bench'] },
    oh_db_ext: { n: 'Overhead DB Triceps', m: 'Triceps', eq: 'Dumbbell', rest: 75, inc: 2.5, small: 1, alts: ['oh_triceps', 'pushdown'] },
    leg_press: { n: 'Leg Press', m: 'Quads', eq: 'Machine', rest: 150, inc: 5, cue: 'Comfortable range. Stop before the knee cares.', alts: ['trap_bar_dl', 'leg_ext'] },
    leg_ext: { n: 'Leg Extension', m: 'Quads', eq: 'Machine', rest: 75, inc: 2.5, small: 1, cue: 'Light. Stop if the knee complains.', alts: ['leg_press'] },
    db_rdl: { n: 'DB RDL', m: 'Hamstrings', eq: 'Dumbbells', rest: 120, inc: 5, cue: 'Soft knees, hips back, dumbbells close to your legs.', alts: ['single_leg_rdl', 'hip_hinge', 'ham_curl', 'seated_ham_curl'] },
    hip_hinge: { n: 'Hip Hinge Machine', m: 'Hamstrings', eq: 'Machine', rest: 120, inc: 5, cue: 'Soft knees, hips back.', alts: ['db_rdl', 'ham_curl'] },
    ham_curl: { n: 'Hamstring Curl', m: 'Hamstrings', eq: 'Machine', rest: 90, inc: 5, cue: 'Hips down. Slow on the way down.', alts: ['seated_ham_curl', 'db_rdl', 'hip_hinge'] },
    seated_ham_curl: { n: 'Seated Ham Curl', m: 'Hamstrings', eq: 'Machine', rest: 90, inc: 5, cue: 'Lean into the stretch.', alts: ['ham_curl', 'db_rdl'] },
    hip_thrust: { n: 'Hip Thrust', m: 'Glutes', eq: 'Machine', rest: 120, inc: 5, cue: 'Shins vertical at the top. Chin tucked.', alts: ['glute_bridge'] },
    trap_bar_dl: { n: 'Trap Bar Deadlift', m: 'Hamstrings', eq: 'Trap bar', rest: 150, restNote: '2–3 min', inc: 5, cue: 'Heavy. Brace, then stand up fast.', alts: ['leg_press'] },
    bulgarian_split: { n: 'Bulgarian Split Squat', m: 'Quads', eq: 'Dumbbells', mode: 'side', side: '/leg', rest: 90, inc: 5, cue: 'Dumbbells. Heavy and explosive.', alts: ['step_up'] },
    step_up: { n: 'Step-Up', m: 'Quads', eq: 'Dumbbells', mode: 'side', side: '/leg', rest: 90, inc: 5, cue: 'Drive through the top foot.', alts: ['bulgarian_split'] },
    single_leg_rdl: { n: 'Single-Leg RDL', m: 'Hamstrings', eq: 'Dumbbells', mode: 'side', side: '/leg', rest: 90, inc: 5, cue: 'Hips square. Soft standing knee.', alts: ['db_rdl'] },
    lateral_bound: { n: 'Lateral Bound', m: 'Power', eq: 'Bodyweight', mode: 'side', side: '/side', nowt: 1, rest: 90, bw: 1, cue: 'Stick each landing. Max distance.', alts: ['box_jump', 'broad_jump', 'trap_bar_jump'] },
    trap_bar_jump: { n: 'Trap Bar Jump', m: 'Power', eq: 'Trap bar', rest: 90, inc: 5, cue: 'Light. Max intent.', alts: ['box_jump', 'lateral_bound'] },
    cossack_squat: { n: 'Cossack Squat', m: 'Legs/Adductors', eq: 'Dumbbells', mode: 'side', side: '/side', rest: 60, inc: 2.5, small: 1, cue: 'Light dumbbells.', alts: [] },
    box_jump: { n: 'Box Jump', m: 'Power', eq: 'Box', mode: 'sets', nowt: 1, rest: 90, bw: 1, cue: 'Soft landing. Step down.', alts: ['broad_jump', 'trap_bar_jump', 'lateral_bound'] },
    broad_jump: { n: 'Broad Jump', m: 'Power', eq: 'Bodyweight', mode: 'sets', nowt: 1, rest: 90, bw: 1, cue: 'Max distance. Stick the landing.', alts: ['box_jump', 'lateral_bound'] },
    sprint: { n: 'Sprint', m: 'Power', eq: 'Turf', mode: 'dist', unit: 'yd', nowt: 1, rest: 90, cue: 'Full speed. Walk back.', alts: ['lateral_shuffle'] },
    lateral_shuffle: { n: 'Lateral Shuffle', m: 'Power', eq: 'Turf', mode: 'dist', unit: 'yd', nowt: 1, rest: 60, cue: 'Stay low. Quick feet.', alts: ['sprint'] },
    copenhagen: { n: 'Copenhagen Plank', m: 'Adductors', eq: 'Bodyweight', mode: 'hold', side: '/side', nowt: 1, rest: 45, bw: 1, cue: 'Timed hold. Short lever if you need it.', alts: ['lateral_step_up'] },
    lateral_step_up: { n: 'Lateral Step-Up', m: 'Adductors', eq: 'Bodyweight', mode: 'side', side: '/leg', nowt: 1, rest: 60, bw: 1, cue: 'Step out and up. Control the lower.', alts: ['copenhagen'] },
    glute_bridge: { n: 'Glute Bridge', m: 'Glutes', eq: 'Machine', rest: 90, inc: 5, alts: ['hip_thrust'] },
    calf_raise: { n: 'Calf Raise', m: 'Calves', eq: 'Machine', rest: 60, inc: 2.5, small: 1, cue: 'Pause in the stretch. Slow lower.', alts: ['seated_calf'] },
    seated_calf: { n: 'Seated Calf Raise', m: 'Calves', eq: 'Machine', rest: 60, inc: 2.5, small: 1, alts: ['calf_raise'] },
    back_ext: { n: 'Back Extension', m: 'Back', eq: 'Machine', rest: 75, inc: 5, cue: 'Hips on the pad. Don’t yank the top.', alts: ['hip_hinge'] },
    abs: { n: 'Abs', m: 'Abs', eq: 'Bodyweight', rest: 60, inc: 5, bw: 1, cue: 'Brace. Move slow.', alts: ['cable_crunch', 'knee_raise'] },
    cable_crunch: { n: 'Cable Crunch', m: 'Abs', eq: 'Cable', rest: 60, inc: 5, alts: ['abs', 'knee_raise'] },
    knee_raise: { n: 'Hanging Knee Raise', m: 'Abs', eq: 'Bar', rest: 60, inc: 5, bw: 1, alts: ['abs', 'cable_crunch'] },
    incline_walk: { n: 'Incline Walk or Bike', m: 'Cardio', eq: 'Cardio', mode: 'min', rest: 0, cue: 'Easy pace. You should be able to talk.', alts: ['bike'] },
    bike: { n: 'Bike', m: 'Cardio', eq: 'Cardio', mode: 'min', rest: 0, alts: ['incline_walk'] },
    mobility: { n: 'Mobility', m: 'Mobility', eq: 'Bodyweight', mode: 'check', rest: 0, cue: 'Hips, ankles, and upper back.', alts: [] },
    couch_stretch: { n: 'Couch Stretch', m: 'Mobility', eq: 'Bodyweight', mode: 'check', nowt: 1, dose: '45s/side', rest: 0, cue: '45 seconds each side.', alts: [] },
    hip_9090: { n: '90/90 Hip Switch', m: 'Mobility', eq: 'Bodyweight', mode: 'check', nowt: 1, dose: '8 total', rest: 0, cue: 'Eight switches.', alts: [] },
    deep_squat_hold: { n: 'Deep Squat Hold', m: 'Mobility', eq: 'Bodyweight', mode: 'check', nowt: 1, dose: '1 min', rest: 0, cue: 'Sit in the bottom.', alts: [] },
    frog_stretch: { n: 'Frog Stretch', m: 'Mobility', eq: 'Bodyweight', mode: 'check', nowt: 1, dose: '1 min', rest: 0, cue: 'Easy knees. Breathe.', alts: [] },
  };

  /* Names for lifts already logged in older versions of the app. */
  const LEGACY = {
    incline_bench: ['Incline Barbell Bench', 'Chest'], weighted_pullup: ['Weighted Pull-up', 'Back'], landmine_press: ['Landmine Press', 'Shoulders'],
    skull_crusher: ['Skull Crusher', 'Triceps'], paused_bench: ['Paused Bench Press', 'Chest'], close_grip_bench: ['Close-Grip Bench', 'Chest'],
    jm_press: ['JM Press', 'Triceps'], dips: ['Dip', 'Triceps'], broad_jump: ['Broad Jump', 'Power'], medball_throw: ['Med-Ball Throw', 'Power'],
    kb_swing: ['Kettlebell Swing', 'Power'], rdl: ['Romanian Deadlift', 'Hamstrings'], trap_rdl: ['Trap-Bar RDL', 'Hamstrings'],
    box_squat: ['Box Squat', 'Quads'], belt_squat: ['Belt Squat', 'Quads'], split_squat: ['Split Squat', 'Quads'], step_up: ['Step-up', 'Quads'],
    reverse_lunge: ['Reverse Lunge', 'Quads'], single_leg_hip_thrust: ['Single-Leg Hip Thrust', 'Glutes'], ball_curl: ['Stability-Ball Curl', 'Hamstrings'],
    leg_press_calf: ['Leg-Press Calf Raise', 'Calves'], back_squat: ['Back Squat', 'Quads'], goblet_squat: ['Goblet Squat', 'Quads'],
    db_calf: ['Single-Leg Calf Raise', 'Calves'], copenhagen: ['Copenhagen Plank', 'Adductors'], side_plank: ['Side Plank', 'Core'],
    pushup: ['Push-up', 'Chest'], bayesian_curl: ['Bayesian Curl', 'Biceps'], band_pull: ['Band Pull-Apart', 'Rear delts'],
  };

  const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const DOWL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  let todayOverride = null;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dkey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function pkey(k) { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d); }
  function addDays(k, n) { const d = pkey(k); d.setDate(d.getDate() + n); return dkey(d); }
  function dowMon(k) { return (pkey(k).getDay() + 6) % 7; }
  function weekStart(k) { return addDays(k, -dowMon(k)); }
  function chicagoKey(date) {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
    } catch (e) { return dkey(date); }
  }
  function chicagoHour(date) {
    try {
      return parseInt(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hourCycle: 'h23' }).format(date), 10);
    } catch (e) { return date.getHours(); }
  }
  function today() { return todayOverride || chicagoKey(new Date()); }
  function setToday(k) { todayOverride = /^\d{4}-\d{2}-\d{2}$/.test(k || '') ? k : null; }
  function isPreview() { return !!todayOverride; }
  function fmtMon(k) { const d = pkey(k); return MONS[d.getMonth()] + ' ' + d.getDate(); }
  function fmtLong(k) { const d = pkey(k); return DOWL[dowMon(k)] + ', ' + MONS[d.getMonth()] + ' ' + d.getDate(); }
  function fmtRange(ws) {
    const we = addDays(ws, 6), a = pkey(ws), b = pkey(we);
    if (a.getMonth() === b.getMonth()) return MONS[a.getMonth()] + ' ' + a.getDate() + '–' + b.getDate();
    return fmtMon(ws) + ' – ' + fmtMon(we);
  }
  function fmtTime(sec) { sec = Math.max(0, Math.round(+sec || 0)); return Math.floor(sec / 60) + ':' + pad(sec % 60); }
  function diffDays(a, b) { return Math.round((pkey(b) - pkey(a)) / 86400000); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }
  function clamp(n, a, b) { n = Math.round(+n || 0); return Math.max(a, Math.min(b, n)); }
  function num(n) { if (n == null || n === '' || isNaN(+n)) return ''; const x = Math.round(+n * 100) / 100; return String(x); }
  function roundLb(lb) { return Math.round(+lb / 2.5) * 2.5; }

  function ex(id, sets, lo, hi, mode) {
    const lib = LIB[id] || {};
    const out = { id: id, sets: sets, lo: lo, hi: hi, w: null, mode: mode || lib.mode || 'sets' };
    if (lib.side) out.side = lib.side;
    if (lib.dose) out.dose = lib.dose;
    return out;
  }
  function tick(id, section, sectionNote) {
    const out = ex(id, 1, 1, 1, 'check');
    if (section) out.section = section;
    if (sectionNote) out.sectionNote = sectionNote;
    return out;
  }
  function keepsSets(mode) { return mode === 'sets' || mode === 'side' || mode === 'hold' || mode === 'dist'; }
  function defaultWeek() {
    return [
      { kind: 'lift', code: 'PUSH', title: 'Push', place: 'crunch', note: 'Chest and shoulders. Leave 1–2 reps in the tank.', optional: [], items: [
        ex('flat_bench', 3, 5, 8), ex('incline_db', 3, 8, 10), ex('seated_db_press', 2, 8, 10),
        ex('pec_deck', 2, 10, 15), ex('lateral_raise', 3, 12, 15), ex('pushdown', 2, 10, 12),
      ] },
      { kind: 'lift', code: 'PULL', title: 'Pull', place: 'crunch', note: 'Back and biceps. Pulldown swaps to an assisted pull-up.', optional: [], items: [
        ex('lat_pulldown', 3, 6, 10), ex('cs_row', 3, 8, 10), ex('cable_row', 2, 10, 12),
        ex('rear_delt_fly', 2, 12, 15), ex('face_pull', 2, 12, 15), ex('db_curl', 2, 10, 12),
      ] },
      { kind: 'rest', code: 'REST', title: 'Rest', place: null, note: 'Off. Walk if you feel like it.', items: [], optional: [] },
      { kind: 'lift', code: 'LEGS', title: 'Legs', place: 'crunch', note: '', optional: [], items: [
        ex('trap_bar_jump', 3, 3, 3),
        ex('trap_bar_dl', 4, 5, 5),
        ex('bulgarian_split', 3, 6, 6),
        ex('cossack_squat', 2, 6, 6),
        ex('copenhagen', 2, 20, 20),
        tick('couch_stretch', 'Mobility finisher', '5–8 min'),
        tick('hip_9090'),
        tick('deep_squat_hold'),
        tick('frog_stretch'),
      ] },
      { kind: 'lift', code: 'ARMS', title: 'Arms', place: 'crunch', note: 'Biceps, triceps, and a little side delt.', optional: [], items: [
        ex('ez_curl', 3, 8, 12), ex('close_grip_bench', 3, 6, 10), ex('incline_curl', 2, 10, 12),
        ex('oh_triceps', 3, 10, 12), ex('hammer_curl', 2, 10, 12), ex('lateral_raise', 2, 15, 15),
      ] },
      { kind: 'rest', code: 'OFF', title: 'Rest', place: null, note: 'Off.', items: [], optional: [] },
      { kind: 'active', code: 'ACT', title: 'Active', place: 'off', note: 'Hockey, mountain bike, run, or something else.', items: [], optional: [] },
    ];
  }

  function resolveEx(id, PE) {
    if (LIB[id]) return LIB[id];
    const custom = PE && PE.customEx && PE.customEx[id];
    if (custom) return { n: custom.n || id, m: custom.m || 'Other', eq: 'Yours', rest: 90, inc: 5, mode: 'sets', alts: [] };
    if (LEGACY[id]) return { n: LEGACY[id][0], m: LEGACY[id][1], eq: '', rest: 90, inc: LEGACY[id][1] === 'Shoulders' || LEGACY[id][1] === 'Biceps' || LEGACY[id][1] === 'Triceps' || LEGACY[id][1] === 'Calves' ? 2.5 : 5, small: LEGACY[id][1] === 'Biceps' || LEGACY[id][1] === 'Calves' ? 1 : 0, mode: 'sets', alts: [] };
    return { n: String(id || 'Exercise').replace(/_/g, ' '), m: 'Other', eq: '', rest: 90, inc: 5, mode: 'sets', alts: [] };
  }

  function freshStore() {
    return { v: 6, created: Date.now(), settings: { name: 'Christopher', units: { w: 'lb' }, haptics: true, sound: true }, workouts: [], fit3: { crunch: {} } };
  }
  function alcoholHabit(h) {
    if (!h || typeof h !== 'object') return false;
    const id = String(h.id || '').toLowerCase();
    if (id === 'noalc' || id === 'noalcohol' || id === 'alcohol') return true;
    return /no\s*alcohol/i.test(h.label || '');
  }
  function proteinHabit(h) {
    if (!h || typeof h !== 'object') return false;
    if (String(h.id || '') === 'protein') return true;
    return /\bprotein\b/i.test(h.label || '');
  }
  function migrateHabits(s) {
    if (!s.settings || typeof s.settings !== 'object') s.settings = {};
    const hadArray = Array.isArray(s.settings.habits);
    const habits = hadArray ? s.settings.habits : [];
    const hidden = s.v28 && Array.isArray(s.v28.hiddenHabits) ? s.v28.hiddenHabits : [];
    let protein = null, proteinAt = 0;
    const next = [];
    habits.forEach(h => {
      if (!h || typeof h !== 'object' || alcoholHabit(h)) return;
      if (proteinHabit(h)) {
        if (!protein) { protein = Object.assign({}, h); proteinAt = next.length; }
        return;
      }
      next.push(h);
    });
    if (!protein) {
      const hid = hidden.find(proteinHabit);
      if (hid) {
        protein = Object.assign({}, hid);
        delete protein.at;
        proteinAt = typeof hid.at === 'number' ? Math.min(Math.max(0, hid.at), next.length) : 0;
      }
    }
    const loggedProtein = s.habitLog && typeof s.habitLog === 'object' && Object.keys(s.habitLog).some(k => s.habitLog[k] && s.habitLog[k].protein);
    if (!protein && loggedProtein) protein = { id: 'protein', ic: '📊' };
    if (protein) {
      protein.id = protein.id || 'protein';
      protein.label = 'Track macros';
      next.splice(Math.min(proteinAt, next.length), 0, protein);
    }
    if (hadArray || protein) s.settings.habits = next;
    if (Array.isArray(s.settings.nn)) s.settings.nn = s.settings.nn.filter(id => id !== 'noalc' && id !== 'noalcohol' && id !== 'alcohol');
    return s;
  }
  function migrateStore(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return freshStore();
    if (!Array.isArray(s.workouts)) s.workouts = [];
    if (!s.settings || typeof s.settings !== 'object') s.settings = {};
    if (!s.fit3 || typeof s.fit3 !== 'object') s.fit3 = {};
    if (!s.fit3.crunch || typeof s.fit3.crunch !== 'object') s.fit3.crunch = {};
    if (!s.checks || typeof s.checks !== 'object' || Array.isArray(s.checks)) s.checks = {};
    migrateHabits(s);
    if (!s.v || s.v < 6) s.v = 6;
    return s;
  }
  function migratePlan(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) p = {};
    if (!Array.isArray(p.rules)) p.rules = [];
    if (!p.customSess || typeof p.customSess !== 'object') p.customSess = {};
    if (!p.customEx || typeof p.customEx !== 'object') p.customEx = {};
    const days = p.fit && Array.isArray(p.fit.template) ? p.fit.template : null;
    const ok = !!(days && days.length === 7 && days.every(d => d && typeof d === 'object' && Array.isArray(d.items)));
    if (!ok) p.fit = { v: 2, template: defaultWeek(), weeks: {} };
    else if ((p.fit.v || 1) < 2) {
      p.fit.previous = { v: p.fit.v || 1, template: p.fit.template, weeks: p.fit.weeks || {} };
      p.fit.template = defaultWeek();
      p.fit.weeks = {};
      p.fit.v = 2;
    } else {
      if (!p.fit.weeks || typeof p.fit.weeks !== 'object') p.fit.weeks = {};
    }
    if (!p.v) p.v = 1;
    applyLegsTemplate(p);
    return p;
  }
  function legsSignature(day) {
    if (!day) return '';
    return (day.items || []).map(it => [it.id, it.sets, it.lo, it.hi, it.mode || 'sets', it.side || '', it.dose || '', it.section || ''].join(':')).join('|');
  }
  function legsSigOf(p) {
    if (!p || !p.fit) return '';
    const parts = [];
    (p.fit.template || []).forEach((d, i) => { if (d && d.code === 'LEGS') parts.push('t' + i + '=' + legsSignature(d)); });
    Object.keys(p.fit.weeks || {}).sort().forEach(ws => {
      Object.keys(p.fit.weeks[ws] || {}).sort().forEach(i => {
        const d = p.fit.weeks[ws][i];
        if (d && d.code === 'LEGS') parts.push(ws + ':' + i + '=' + legsSignature(d));
      });
    });
    return parts.join('||');
  }
  function applyLegsTemplate(p) {
    if (!p.fit || !Array.isArray(p.fit.template)) return;
    const next = defaultWeek().find(d => d.code === 'LEGS');
    const sig = legsSignature(next);
    p.fit.template = p.fit.template.map(d => (d && d.code === 'LEGS' && legsSignature(d) !== sig) ? clone(next) : d);
    Object.keys(p.fit.weeks || {}).forEach(ws => {
      const w = p.fit.weeks[ws];
      Object.keys(w || {}).forEach(i => {
        const d = w[i];
        if (d && d.code === 'LEGS' && legsSignature(d) !== sig) w[i] = clone(next);
      });
    });
  }

  function load(storage) {
    let raw = null, praw = null;
    try { raw = storage.getItem(STORE_KEY); } catch (e) {}
    try { praw = storage.getItem(PLAN_KEY); } catch (e) {}
    let parsed = null, badStore = false;
    if (raw) {
      try { parsed = JSON.parse(raw); }
      catch (e) {
        badStore = true;
        try { storage.setItem(STORE_KEY + '.rescue-' + Date.now(), raw); } catch (e2) {}
      }
    }
    if (!badStore && raw) {
      try { if (!storage.getItem(STORE_KEY + '.backup-v2.9')) storage.setItem(STORE_KEY + '.backup-v2.9', raw); } catch (e) {}
      try { if (!storage.getItem(STORE_KEY + '.backup-v3.2')) storage.setItem(STORE_KEY + '.backup-v3.2', raw); } catch (e) {}
      try { if (!storage.getItem(STORE_KEY + '.backup-v3.3')) storage.setItem(STORE_KEY + '.backup-v3.3', raw); } catch (e) {}
      try { if (!storage.getItem(STORE_KEY + '.backup-v4.0')) storage.setItem(STORE_KEY + '.backup-v4.0', raw); } catch (e) {}
    }
    let plan = null, badPlan = false;
    if (praw) {
      try { plan = JSON.parse(praw); }
      catch (e) {
        badPlan = true;
        try { storage.setItem(PLAN_KEY + '.rescue-' + Date.now(), praw); } catch (e2) {}
      }
    }
    if (!badPlan && praw) {
      try { if (!storage.getItem(PLAN_KEY + '.backup-v3.2')) storage.setItem(PLAN_KEY + '.backup-v3.2', praw); } catch (e) {}
      try { if (!storage.getItem(PLAN_KEY + '.backup-v3.3')) storage.setItem(PLAN_KEY + '.backup-v3.3', praw); } catch (e) {}
      try { if (!storage.getItem(PLAN_KEY + '.backup-v4.0')) storage.setItem(PLAN_KEY + '.backup-v4.0', praw); } catch (e) {}
    }
    const hadFit = !!(plan && plan.fit && Array.isArray(plan.fit.template) && plan.fit.template.length === 7);
    const priorFitV = plan && plan.fit ? (plan.fit.v || 1) : 0;
    const beforeLegs = !badPlan ? legsSigOf(plan) : '';
    const S = migrateStore(badStore ? null : parsed);
    const PE = migratePlan(badPlan ? null : plan);
    const replaced = !badPlan && hadFit && PE.fit && PE.fit.v === 2 && priorFitV < 2;
    const legsChanged = !badPlan && hadFit && beforeLegs !== legsSigOf(PE);
    if (!badPlan && (!hadFit || replaced || legsChanged)) {
      try {
        if (!hadFit && praw && !storage.getItem(PLAN_KEY + '.backup-pre-fit')) storage.setItem(PLAN_KEY + '.backup-pre-fit', praw);
        if (replaced && praw && !storage.getItem(PLAN_KEY + '.backup-pre-ppl')) storage.setItem(PLAN_KEY + '.backup-pre-ppl', praw);
        if (legsChanged && praw && !storage.getItem(PLAN_KEY + '.backup-v3.4')) storage.setItem(PLAN_KEY + '.backup-v3.4', praw);
        if (legsChanged && praw && !storage.getItem(PLAN_KEY + '.backup-v3.5')) storage.setItem(PLAN_KEY + '.backup-v3.5', praw);
        storage.setItem(PLAN_KEY, JSON.stringify(PE));
      } catch (e) {}
    }
    return { S: S, PE: PE, badStore: badStore, badPlan: badPlan };
  }

  function normalizeItem(it, PE) {
    const lib = resolveEx(it.id, PE);
    const mode = it.mode || lib.mode || 'sets';
    let lo = clamp(it.lo != null ? it.lo : 8, 1, 300);
    let hi = clamp(it.hi != null ? it.hi : lo, 1, 300);
    if (hi < lo) hi = lo;
    const out = {
      id: it.id, mode: mode,
      sets: keepsSets(mode) ? clamp(it.sets != null ? it.sets : (mode === 'hold' ? 2 : (lib.small ? 2 : 3)), 1, 10) : 1,
      lo: lo, hi: hi, w: it.w == null || it.w === '' ? null : +it.w,
    };
    if (it.side || lib.side) out.side = it.side || lib.side;
    if (it.dose || lib.dose) out.dose = it.dose || lib.dose;
    if (it.section) out.section = it.section;
    if (it.sectionNote) out.sectionNote = it.sectionNote;
    if (it.wAt) out.wAt = it.wAt;
    return out;
  }
  function normalizeDay(d, PE) {
    const src = d || {};
    return {
      kind: src.kind || 'rest',
      code: src.code || 'REST',
      title: src.title || 'Rest',
      place: src.place == null ? null : src.place,
      note: src.note || '',
      items: (Array.isArray(src.items) ? src.items : []).filter(it => it && it.id).map(it => normalizeItem(it, PE)),
      optional: (Array.isArray(src.optional) ? src.optional : []).filter(it => it && it.id).map(it => normalizeItem(it, PE)),
    };
  }
  const OHIO = {
    '2026-12-23': { kind: 'active', title: 'Travel / Active', note: '10k steps + Bible (basement treadmill if short)', walk: true },
    '2026-12-24': { kind: 'active', title: 'Treadmill Walk', note: '30 min basement walk · 10k steps · Bible', walk: true, walkMin: 30 },
    '2026-12-25': { kind: 'active', title: 'Christmas Walk', note: '30 min treadmill walk after dinner · 10k steps · Bible', walk: true, walkMin: 30 },
    '2026-12-26': { code: 'PUSH', gym: 'Gym 1 of 3' },
    '2026-12-27': { code: 'PULL', gym: 'Gym 2 of 3', note: 'Add 2 extra sets of DB Curls. Arms day is skipped this week.', extraCurls: 2 },
    '2026-12-28': { code: 'LEGS', gym: 'Gym 3 of 3' },
    '2026-12-29': { kind: 'active', title: 'Travel Home / Active', note: '10k steps + Bible · stretch if stiff', walk: true },
  };
  function ohioMeta(k) { return OHIO[k] || null; }
  function scoreFromCount(n) {
    n = Math.max(0, Math.min(3, n | 0));
    return [0, 33, 67, 100][n];
  }
  function rollAverage(end, span, first, scoreOf) {
    if (!first || !end || first > end) return 0;
    let from = addDays(end, 1 - span);
    if (first > from) from = first;
    let sum = 0, days = 0;
    for (let k = from; k <= end; k = addDays(k, 1)) {
      sum += scoreOf(k) || 0;
      days++;
    }
    return days ? Math.round(sum / days) : 0;
  }
  function daysWon(first, end, scoreOf) {
    if (!first || !end || first > end) return 0;
    let n = 0;
    for (let k = first; k <= end; k = addDays(k, 1)) if ((scoreOf(k) || 0) === 100) n++;
    return n;
  }
  function bibleReading(k) {
    const fixed = {
      '2026-12-23': 'Luke 1:26–56',
      '2026-12-24': 'Isaiah 9:1–7 & Matt 1:18–25',
      '2026-12-25': 'Luke 2:1–20',
      '2026-12-26': 'Proverbs 3:1–12',
      '2026-12-27': 'Philippians 3:12–16',
      '2026-12-28': 'Joshua 1:1–9',
      '2026-12-29': 'Psalm 90:12–17 & Prov 16:1–9',
      '2026-12-30': 'Psalm 1',
      '2026-12-31': 'Psalm 121',
    };
    if (fixed[k]) return fixed[k];
    if (k >= '2027-01-01') {
      const day = +String(k).slice(8, 10);
      if (day >= 1 && day <= 31) return 'Proverbs ' + day;
    }
    return '';
  }
  function ohioBanner(k) { return k >= '2026-12-22' && k <= '2026-12-29'; }
  function templateByCode(PE, code) {
    const t = ((PE && PE.fit && PE.fit.template) || []).find(d => d && d.code === code);
    return t ? normalizeDay(clone(t), PE) : null;
  }
  function ohioDay(PE, k) {
    const meta = ohioMeta(k);
    if (!meta) return null;
    if (meta.kind === 'active') {
      return normalizeDay({ kind: 'active', code: 'ACT', title: meta.title, place: 'off', note: meta.note, items: [], optional: [] }, PE);
    }
    const day = templateByCode(PE, meta.code) || normalizeDay(clone(PE.fit.template[dowMon(k)]), PE);
    const bits = [meta.gym, meta.note].filter(Boolean);
    day.note = bits.join('. ') + (day.note ? '. ' + day.note : '');
    if (meta.extraCurls) {
      day.items.forEach(it => {
        if (it.id === 'db_curl') it.sets = Math.min(10, (it.sets || 2) + meta.extraCurls);
      });
    }
    return day;
  }
  function dayFor(PE, k) {
    const trip = ohioDay(PE, k);
    if (trip) return trip;
    const i = dowMon(k), ws = weekStart(k);
    const bucket = PE.fit.weeks[ws];
    const ov = bucket && (bucket[i] || bucket[String(i)]);
    return normalizeDay(clone(ov || PE.fit.template[i]), PE);
  }
  function setDay(PE, k, day) {
    const i = String(dowMon(k)), ws = weekStart(k);
    if (!PE.fit.weeks[ws]) PE.fit.weeks[ws] = {};
    PE.fit.weeks[ws][i] = normalizeDay(clone(day), PE);
    return PE;
  }
  function setTemplateDay(PE, k, day) {
    PE.fit.template[dowMon(k)] = normalizeDay(clone(day), PE);
    return PE;
  }
  function swapDays(PE, k1, k2, every) {
    if (k1 === k2) return PE;
    if (every) {
      const i = dowMon(k1), j = dowMon(k2);
      const t = PE.fit.template;
      const tmp = t[i]; t[i] = t[j]; t[j] = tmp;
      Object.keys(PE.fit.weeks).forEach(ws => {
        const w = PE.fit.weeks[ws]; if (!w) return;
        const si = String(i), sj = String(j);
        const a = w[si], b = w[sj];
        if (a === undefined && b === undefined) return;
        if (a === undefined) delete w[sj]; else w[sj] = a;
        if (b === undefined) delete w[si]; else w[si] = b;
      });
    } else {
      const a = dayFor(PE, k1), b = dayFor(PE, k2);
      setDay(PE, k1, b);
      setDay(PE, k2, a);
    }
    return PE;
  }

  function alternatives(id, day, PE) {
    const lib = resolveEx(id, PE);
    const mode = lib.mode || 'sets';
    const explicit = (lib.alts || []).filter(k => LIB[k]);
    const more = Object.keys(LIB).filter(k => k !== id && explicit.indexOf(k) < 0 && LIB[k].m === lib.m && (LIB[k].mode || 'sets') === mode);
    more.sort((a, b) => LIB[a].n.localeCompare(LIB[b].n));
    let list = explicit.concat(more);
    if (day && (day.code === 'LEGS' || day.code === 'LA' || day.code === 'LB')) list = list.filter(k => !KNEE_BAN[k]);
    return list;
  }
  function libraryGroups(day) {
    const order = ['Chest', 'Back', 'Shoulders', 'Rear delts', 'Biceps', 'Triceps', 'Forearms', 'Quads', 'Hamstrings', 'Glutes', 'Adductors', 'Legs/Adductors', 'Calves', 'Abs', 'Power', 'Cardio', 'Mobility'];
    const lower = day && (day.code === 'LEGS' || day.code === 'LA' || day.code === 'LB');
    return order.map(m => ({
      m: m,
      ids: Object.keys(LIB).filter(id => LIB[id].m === m && !(lower && KNEE_BAN[id])),
    })).filter(g => g.ids.length);
  }

  function lastPerf(workouts, exId, beforeDate) {
    let best = null;
    (workouts || []).forEach(w => {
      if (!w || !w.endedAt) return;
      if (beforeDate && w.date > beforeDate) return;
      (w.exercises || []).forEach(e => {
        if ((e.ex || e.id) !== exId) return;
        const sets = (e.sets || []).filter(s => s && s.done && (s.r != null || s.w != null));
        if (!sets.length) return;
        const rec = { date: w.date, end: w.endedAt || 0, sets: sets };
        if (!best || rec.date > best.date || (rec.date === best.date && rec.end > best.end)) best = rec;
      });
    });
    return best;
  }
  function nextLoad(topLb, lib, unit) {
    const small = !!(lib && (lib.small || lib.inc === 2.5));
    if (unit === 'kg') {
      const step = small ? 1.25 : 2.5;
      const cur = topLb ? Math.round((topLb / 2.20462) * 4) / 4 : 0;
      return { w: (cur + step) * 2.20462, label: '+' + step + ' kg' };
    }
    const step = small ? 2.5 : 5;
    return { w: roundLb((+topLb || 0) + step), label: '+' + step + ' lb' };
  }
  function suggest(item, last, unit, PE) {
    if (!item || !last) return null;
    const lib = resolveEx(item.id, PE);
    if ((item.mode || lib.mode || 'sets') !== 'sets') return null;
    const hi = +item.hi, need = +item.sets || 1;
    const done = (last.sets || []).filter(s => s && s.done && s.r != null && +s.r > 0);
    if (done.length < need) return null;
    const use = done.slice(0, need);
    if (!use.every(s => +s.r >= hi)) return null;
    const topW = Math.max(0, ...use.map(s => +s.w || 0));
    const nxt = nextLoad(topW, lib, unit);
    return { w: nxt.w, text: 'All sets hit ' + hi + '. Try ' + nxt.label + '.' };
  }
  function planIsNewer(item, last) {
    return !!(item && item.w != null && item.wAt && last && item.wAt > (last.end || 0));
  }
  function prefill(item, last, unit, PE) {
    const lib = resolveEx(item.id, PE);
    const mode = item.mode || lib.mode || 'sets';
    const sug = mode === 'sets' && !planIsNewer(item, last) ? suggest(item, last, unit, PE) : null;
    const n = keepsSets(mode) ? (item.sets || 1) : 1;
    const bare = mode === 'hold' || mode === 'dist' || ((mode === 'side' || mode === 'sets') && lib.nowt);
    const sets = [];
    for (let i = 0; i < n; i++) {
      if (mode === 'check') { sets.push({ w: null, r: null, done: false }); continue; }
      if (mode === 'min') { sets.push({ w: null, r: item.lo || 20, done: false }); continue; }
      if (bare) {
        const r = last && last.sets[i] && last.sets[i].r != null ? +last.sets[i].r : item.lo;
        sets.push({ w: null, r: r, done: false });
        continue;
      }
      let w = null, r = item.lo;
      if (planIsNewer(item, last)) { w = item.w; r = item.lo; }
      else if (sug) { w = sug.w; r = item.lo; }
      else if (last && last.sets[i]) { w = last.sets[i].w == null ? null : +last.sets[i].w; r = last.sets[i].r != null ? +last.sets[i].r : item.lo; }
      else if (last && last.sets.length) {
        const top = last.sets.reduce((a, s) => (+s.w || 0) >= (+a.w || 0) ? s : a, last.sets[0]);
        w = top.w == null ? null : +top.w; r = item.lo;
      } else if (item.w != null) w = item.w;
      sets.push({ w: w, r: r, done: false });
    }
    return { sets: sets, sug: sug };
  }

  function topSeries(workouts, exId) {
    const by = {};
    (workouts || []).forEach(w => {
      if (!w || !w.endedAt) return;
      (w.exercises || []).forEach(e => {
        if ((e.ex || e.id) !== exId) return;
        (e.sets || []).forEach(s => {
          if (!s || !s.done) return;
          const weight = s.w == null || s.w === '' ? null : +s.w;
          const reps = s.r == null || s.r === '' ? null : +s.r;
          if (weight == null && reps == null) return;
          const prev = by[w.date];
          const better = !prev || (weight || 0) > (prev.w || 0) || ((weight || 0) === (prev.w || 0) && (reps || 0) > (prev.r || 0));
          if (better) by[w.date] = { date: w.date, w: weight, r: reps };
        });
      });
    });
    return Object.values(by).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  }
  function chartValue(pts) {
    if (!pts.length) return null;
    return pts.some(p => p.w > 0) ? 'w' : 'r';
  }

  function countsAsCrunch(w) {
    if (!w || !w.endedAt) return false;
    if (w.place === 'crunch') return true;
    if (w.place === 'off' || w.kind === 'hockey' || w.kind === 'active' || w.kind === 'rest') return false;
    if (w.kind === 'recovery' || w.kind === 'lift') return true;
    if (w.kind === 'cardio') return false;
    const t = (w.title || '').toLowerCase();
    if (/hockey|run|mtb|swim|walk|bike|ride/.test(t)) return false;
    if (/upper|lower|push|pull|full|leg|chest|arm/.test(t)) return true;
    return false;
  }
  function crunchSet(S, ws) {
    const we = addDays(ws, 6), days = new Set();
    (S.workouts || []).forEach(w => { if (w.date >= ws && w.date <= we && countsAsCrunch(w)) days.add(w.date); });
    const flags = (S.fit3 && S.fit3.crunch) || {};
    Object.keys(flags).forEach(k => {
      if (k < ws || k > we) return;
      if (flags[k] === true) days.add(k);
      if (flags[k] === false) days.delete(k);
    });
    return days;
  }
  function recoveryMap(workouts, end, PE) {
    const from = addDays(end, -RECOVERY_DAYS);
    const map = {};
    (workouts || []).forEach(w => {
      if (!w || w.date < from || w.date > end) return;
      if (!w.endedAt && !w._live) return;
      (w.exercises || []).forEach(e => {
        if (!(e.sets || []).some(s => s && s.done)) return;
        const raw = e.muscle || resolveEx(e.ex || e.id, PE).m || '';
        String(raw).split('/').forEach(part => {
          const name = part.trim();
          if (!name || RECOVERY_SKIP[name]) return;
          if (!map[name] || map[name] < w.date) map[name] = w.date;
        });
      });
    });
    return Object.keys(map).map(m => ({ m: m, date: map[m], ago: diffDays(map[m], end) })).sort((a, b) => a.ago - b.ago || a.m.localeCompare(b.m));
  }

  function wOut(lb, unit) {
    if (lb == null || lb === '' || isNaN(+lb)) return '';
    if (unit === 'kg') return num(Math.round((+lb / 2.20462) * 4) / 4);
    return num(roundLb(lb));
  }
  function wIn(v, unit) {
    if (v == null || v === '' || isNaN(+v)) return null;
    return unit === 'kg' ? +v * 2.20462 : +v;
  }
  function unitOf(S) { return S && S.settings && S.settings.units && S.settings.units.w === 'kg' ? 'kg' : 'lb'; }
  function unitLabel(unit) { return unit === 'kg' ? 'kg' : 'lb'; }

  function prescript(item, unit, PE) {
    const lib = resolveEx(item.id, PE);
    const mode = item.mode || lib.mode || 'sets';
    if (mode === 'check') return item.dose || lib.dose || 'Tap when done';
    if (mode === 'min') return item.lo + '–' + item.hi + ' min';
    const side = item.side || lib.side || '';
    if (mode === 'hold') {
      const body = item.lo === item.hi ? item.lo + 's' : item.lo + '–' + item.hi + 's';
      return item.sets + '×' + body + side;
    }
    if (mode === 'dist') return item.sets + '×' + item.lo + (lib.unit ? ' ' + lib.unit : '');
    let s = item.lo === item.hi ? item.sets + '×' + item.lo : item.sets + '×' + item.lo + '–' + item.hi;
    if (mode === 'side') s += side || '/side';
    if (item.w != null && mode !== 'hold' && mode !== 'dist') s += ' · ' + wOut(item.w, unit) + ' ' + unitLabel(unit);
    return s;
  }
  function lastLine(last, mode, unit) {
    if (!last) return '';
    if (mode === 'check') return 'Last time · ' + fmtMon(last.date) + ' · done';
    if (mode === 'min') {
      const m = last.sets.find(s => s.r != null);
      return 'Last time · ' + fmtMon(last.date) + (m ? ' · ' + m.r + ' min' : '');
    }
    if (mode === 'hold') {
      const bits = last.sets.filter(s => s.r != null).map(s => s.r + 's');
      return 'Last time · ' + fmtMon(last.date) + ' · ' + bits.join(' · ');
    }
    if (mode === 'dist') {
      const bits = last.sets.filter(s => s.r != null).map(s => s.r + ' yd');
      return 'Last time · ' + fmtMon(last.date) + ' · ' + bits.join(' · ');
    }
    const bits = last.sets.filter(s => s.r != null).map(s => (mode === 'side' && !s.w) ? String(s.r) : ((s.w ? wOut(s.w, unit) : 'BW') + '×' + s.r));
    return 'Last time · ' + fmtMon(last.date) + ' · ' + bits.join(' · ');
  }
  function loggedLine(w, unit, PE) {
    const bits = [];
    (w.exercises || []).forEach(e => {
      const done = (e.sets || []).filter(s => s && s.done && s.r != null);
      if (!done.length) return;
      const lib = resolveEx(e.ex || e.id, PE);
      const mode = e.mode || lib.mode || 'sets';
      if (mode === 'min') bits.push(lib.n.split(' ')[0] + ' ' + done[0].r + 'm');
      else if (mode === 'check') bits.push(lib.n);
      else if (mode === 'hold') bits.push(lib.n.split(' ')[0] + ' ' + done[0].r + 's');
      else if (mode === 'dist') bits.push(lib.n.split(' ')[0] + ' ' + done[0].r + 'yd');
      else if (mode === 'side' && !done.some(s => s.w)) bits.push((e.name || lib.n).split(' ').slice(0, 2).join(' ') + ' ' + done[0].r);
      else {
        const top = done.reduce((a, s) => ((+s.w || 0) > (+a.w || 0) || ((+s.w || 0) === (+a.w || 0) && (+s.r || 0) > (+a.r || 0))) ? s : a, done[0]);
        bits.push((e.name || lib.n).split(' ').slice(0, 2).join(' ') + ' ' + (top.w ? wOut(top.w, unit) : 'BW') + '×' + top.r);
      }
    });
    return bits.slice(0, 3).join(' · ');
  }

  return {
    STORE_KEY: STORE_KEY, PLAN_KEY: PLAN_KEY, CRUNCH_GOAL: CRUNCH_GOAL, LIB: LIB, LEGACY: LEGACY, KNEE_BAN: KNEE_BAN, DOW: DOW,
    dkey: dkey, pkey: pkey, addDays: addDays, dowMon: dowMon, weekStart: weekStart, today: today, setToday: setToday, isPreview: isPreview, chicagoKey: chicagoKey, chicagoHour: chicagoHour,
    fmtMon: fmtMon, fmtLong: fmtLong, fmtRange: fmtRange, fmtTime: fmtTime, diffDays: diffDays, clone: clone, uid: uid,
    defaultWeek: defaultWeek, resolveEx: resolveEx, migrateStore: migrateStore, migratePlan: migratePlan, load: load,
    normalizeDay: normalizeDay, dayFor: dayFor, ohioMeta: ohioMeta, ohioBanner: ohioBanner, bibleReading: bibleReading, scoreFromCount: scoreFromCount, rollAverage: rollAverage, daysWon: daysWon, setDay: setDay, setTemplateDay: setTemplateDay, swapDays: swapDays,
    alternatives: alternatives, libraryGroups: libraryGroups, lastPerf: lastPerf, suggest: suggest, prefill: prefill,
    topSeries: topSeries, chartValue: chartValue, countsAsCrunch: countsAsCrunch, crunchSet: crunchSet, recoveryMap: recoveryMap,
    wOut: wOut, wIn: wIn, unitOf: unitOf, unitLabel: unitLabel, prescript: prescript, lastLine: lastLine, loggedLine: loggedLine,
    nextLoad: nextLoad,
  };
});
