// Logic tests for the browser-global scripts — no deps, no build step.
// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load() {
  const store = new Map();
  const ctx = {
    console,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  };
  vm.createContext(ctx);
  // `const` declarations don't attach to the context, so expose them explicitly.
  const src = ['data.js', 'progress.js', 'storage.js', 'mastery.js']
    .map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'))
    .join('\n');
  vm.runInContext(`${src}
    this.api = { KK_LEVELS, KK_ROUND_SIZE, KK_HOMEROW, kkDefaultState, kkLoadState, kkSaveState,
      kkRecordRound, kkUpdateMastery, kkComposeRound, kkSpeedPace, kkRoundSmoothness };`, ctx);
  return ctx.api;
}

test('round composition always fills the round, even from a small pool', () => {
  const kk = load();
  const items = kk.kkComposeRound(kk.KK_HOMEROW, {}, kk.KK_ROUND_SIZE);
  assert.equal(items.length, kk.KK_ROUND_SIZE);
  for (const it of items) assert.ok(kk.KK_HOMEROW.includes(it));
});

test('mastery never drops below 0 or rises above 5', () => {
  const kk = load();
  const map = {};
  for (let i = 0; i < 10; i++) kk.kkUpdateMastery(map, 'a', 'first');
  assert.equal(map.a.box, 5);
  for (let i = 0; i < 10; i++) kk.kkUpdateMastery(map, 'a', 'struggle');
  assert.equal(map.a.box, 0);
  kk.kkUpdateMastery(map, 'a', 'retry');
  assert.equal(map.a.box, 0);
  assert.equal(map.a.seen, 21);
});

test('a mashed round cannot set a speed best', () => {
  const kk = load();
  const p = kk.kkDefaultState();
  kk.kkRecordRound(p, 'homerow', { cps: 9, firstTryRatio: 0.3, bestStreak: 1, itemCount: 10 });
  assert.equal(p.stats.perLevel.homerow.bestCps, 0);
  assert.equal(p.stats.perLevel.homerow.baselineCps, 0);
});

test('tier crown bonuses pay once per rung', () => {
  const kk = load();
  const p = kk.kkDefaultState();
  const first = kk.kkRecordRound(p, 'homerow', { cps: 2, firstTryRatio: 1, bestStreak: 10, itemCount: 10 });
  assert.ok(first.accBonus > 0);
  const again = kk.kkRecordRound(p, 'homerow', { cps: 2, firstTryRatio: 1, bestStreak: 10, itemCount: 10 });
  assert.equal(again.accBonus, 0);
  assert.equal(again.speedBonus, 0);
});

test('speed tier is relative to the child\'s own baseline', () => {
  const kk = load();
  const p = kk.kkDefaultState();
  kk.kkRecordRound(p, 'words', { cps: 1, firstTryRatio: 0.9, bestStreak: 3, itemCount: 10 });
  const d = kk.kkRecordRound(p, 'words', { cps: 1.3, firstTryRatio: 0.9, bestStreak: 3, itemCount: 10 });
  assert.equal(p.stats.perLevel.words.speedTier, 2); // 1.3x → "Kvick"
  assert.ok(d.newBestCps && d.faster);
});

test('milestones are paid exactly once', () => {
  const kk = load();
  const p = kk.kkDefaultState();
  let hits = 0;
  for (let i = 0; i < 12; i++) {
    const d = kk.kkRecordRound(p, 'homerow', { cps: 1, firstTryRatio: 0.5, bestStreak: 1, itemCount: 10 });
    hits += d.milestonesHit.filter((m) => m.id === 'rounds5').length;
  }
  assert.equal(hits, 1);
});

test('pace ribbon only fills within 0.04..1', () => {
  const kk = load();
  const p = kk.kkDefaultState();
  const st = p.stats.perLevel.homerow;
  assert.equal(kk.kkSpeedPace(st).fill, 0.04);
  st.baselineCps = 1; st.bestCps = 10; st.speedTier = 5;
  assert.equal(kk.kkSpeedPace(st).fill, 1);
});

test('save/load round-trips and sanitises corrupt values', () => {
  const kk = load();
  const p = kk.kkDefaultState();
  p.crowns = 42;
  p.unlocked.push('letters', 'bogus');
  p.mastery.keys.a = { box: 99, seen: -3 };
  p.cosmetics = { owned: ['guld', 'fake'], equipped: 'fake' };
  kk.kkSaveState(p);
  const back = kk.kkLoadState();
  assert.equal(back.crowns, 42);
  assert.deepEqual([...back.unlocked], ['homerow', 'letters']);
  assert.equal(back.mastery.keys.a.box, 5);
  assert.equal(back.mastery.keys.a.seen, 0);
  assert.deepEqual([...back.cosmetics.owned], ['guld']);
  assert.equal(back.cosmetics.equipped, null);
});

test('garbage in storage falls back to a fresh profile', () => {
  const kk = load();
  kk.kkSaveState('not an object');
  const back = kk.kkLoadState();
  assert.equal(back.crowns, 0);
  assert.deepEqual([...back.unlocked], ['homerow']);
});
