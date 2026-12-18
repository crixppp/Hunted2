import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODES,
  configFor,
  isCustom,
  rulesKey,
  createSession,
  validateSession,
  advance,
  snapshot,
  intervalAt,
  randomInt,
  formatTime,
  MAX_AGE,
  MAX_START_DELAY,
  PANIC_TRANSITION,
} from '../engine.js';
import { parseSetup, setupLink } from '../setup.js';
const now = 1800000000000;
const immediate = { config: { hideSeconds: 0 } };

test('presets give a full hiding phase before the first cue', () => {
  for (const mode of Object.keys(MODES)) {
    const game = createSession(mode, 30, now);
    assert.equal(game.huntAt, now + 30000);
    assert.equal(game.nextCueAt, now + 60000);
    assert.equal(snapshot(game, now + 29999).hiding, true);
    assert.equal(advance(game, now + 30000).hide, true);
    assert.equal(advance(game, now + 30000).hide, false);
    assert.equal(advance(game, now + 59999).cue, false);
    assert.equal(advance(game, now + 60000).cue, true);
    assert.equal(game.cues, 1);
  }
});
test('normal intervals shorten by mode and stop at three seconds', () => {
  const classic = createSession('classic', 30, now, immediate);
  assert.equal(intervalAt(classic, now + 60000), 28);
  assert.equal(intervalAt(createSession('classic', 3, now, immediate), now + 120000), 3);
  assert.equal(intervalAt(createSession('blitz', 30, now, immediate), now + 60000), 27);
});
test('panic is continuous at entry, monotonic through the ramp, and floored at 0.4s', () => {
  for (const [mode, preset] of Object.entries(MODES))
    for (const base of [3, 30, 90, 120]) {
      const game = createSession(mode, base, now, immediate);
      const at = now + preset.panicAfter * 1000;
      assert.equal(intervalAt(game, at), intervalAt(game, at - 1));
      assert.equal(snapshot(game, at - 1).panic, false);
      assert.equal(advance(game, at).panic, true);
      assert.equal(advance(game, at).panic, false);
      let previous = intervalAt(game, at);
      for (let elapsed = 1; elapsed <= PANIC_TRANSITION + 1000; elapsed++) {
        const interval = intervalAt(game, at + elapsed * 1000);
        assert.ok(interval <= previous);
        assert.ok(interval >= 0.4);
        previous = interval;
      }
      assert.equal(intervalAt(game, at + PANIC_TRANSITION * 1000), 1);
      assert.equal(intervalAt(game, at + 10000000), 0.4);
    }
});
test('panic preserves a pending cue rather than abruptly rescheduling it', () => {
  const game = createSession('classic', 90, now, immediate);
  game.cycleAt = now + 290000;
  game.nextCueAt = now + 370000;
  const events = advance(game, now + 300000);
  assert.equal(events.panic, true);
  assert.equal(events.cue, false);
  assert.equal(game.nextCueAt, now + 370000);
  assert.equal(advance(game, now + 370000).cue, true);
});
test('deadline wins take priority over a simultaneous cue and clamp survival after reload', () => {
  const game = createSession('classic', 30, now, { config: { hideSeconds: 10, roundSeconds: 60 } });
  assert.equal(game.endAt, now + 70000);
  advance(game, now + 40000);
  assert.equal(game.cues, 1);
  assert.equal(snapshot(game, now + 69999).finished, false);
  const events = advance(game, now + 70000);
  assert.equal(events.finished, true);
  assert.equal(events.cue, false);
  assert.equal(events.hide, false);
  assert.equal(events.panic, false);
  assert.equal(game.cues, 1);
  const restored = validateSession(JSON.parse(JSON.stringify(game)), now + 600000);
  assert.ok(restored);
  assert.equal(advance(restored, now + 600000).finished, true);
  assert.equal(snapshot(restored, now + 600000).elapsed, 60);
  assert.equal(snapshot(restored, now + 600000).roundLeft, 0);
  assert.equal(createSession('classic', 30, now).endAt, null);
});
test('two devices joining at different times use the same scheduled hiding and hunt times', () => {
  const startAt = now + 120000;
  const a = createSession('classic', 30, now, {
    startAt,
    config: { hideSeconds: 45, roundSeconds: 180 },
  });
  const b = createSession('classic', 60, now + 30000, {
    startAt,
    config: { hideSeconds: 45, roundSeconds: 180 },
  });
  assert.equal(a.huntAt, b.huntAt);
  assert.equal(a.endAt, b.endAt);
  assert.equal(snapshot(a, now).scheduled, true);
  assert.equal(snapshot(a, now).left, 120);
  assert.equal(advance(a, startAt - 1).hide, false);
  assert.equal(snapshot(a, startAt).hiding, true);
  assert.equal(advance(a, startAt + 45000).hide, true);
  assert.ok(validateSession(a, startAt + 45000));
  assert.throws(() => createSession('classic', 30, now, { startAt: now - 1 }));
  assert.throws(() => createSession('classic', 30, now, { startAt: now + MAX_START_DELAY + 1 }));
});
test('reload after suspension emits one catch-up cue and schedules from now', () => {
  const game = createSession('classic', 30, now);
  const restored = validateSession(JSON.parse(JSON.stringify(game)), now + 240000);
  assert.ok(restored);
  assert.equal(advance(restored, now + 240000).cue, true);
  assert.equal(restored.cues, 1);
  assert.equal(restored.nextCueAt, now + 240000 + 24000);
  assert.equal(advance(restored, now + 240000).cue, false);
});
test('custom settings validate bounds, order and types without mutating presets', () => {
  const custom = configFor('classic', {
    hideSeconds: 0,
    min: 3,
    max: 120,
    panicAfter: 60,
    roundSeconds: 3600,
  });
  assert.equal(isCustom('classic', custom), true);
  assert.equal(isCustom('classic', configFor('classic')), false);
  for (const bad of [
    { min: 91, max: 90 },
    { min: 2 },
    { max: 121 },
    { hideSeconds: -1 },
    { hideSeconds: 121 },
    { panicAfter: 59 },
    { panicAfter: 1801 },
    { roundSeconds: 1 },
    { roundSeconds: 3601 },
    { min: '15' },
    { min: NaN },
    { hideSeconds: 1.5 },
  ])
    assert.throws(() => configFor('classic', bad));
  assert.equal(MODES.classic.min, 15);
  assert.notEqual(rulesKey('classic', custom), rulesKey('classic', configFor('classic')));
});
test('share links round-trip every setting and the absolute start under a subdirectory', () => {
  const config = configFor('blitz', {
    hideSeconds: 45,
    min: 20,
    max: 70,
    panicAfter: 240,
    roundSeconds: 600,
  });
  const url = setupLink(
    'https://example.org/Hunted2/index.html?old=1',
    'blitz',
    config,
    now + 120000,
  );
  assert.equal(url.pathname, '/Hunted2/');
  assert.equal(url.searchParams.has('old'), false);
  assert.deepEqual(parseSetup(url.search, now), {
    valid: true,
    shared: true,
    mode: 'blitz',
    config,
    startAt: now + 120000,
  });
  assert.equal(parseSetup('?mode=endurance&role=prey', now).config.max, 120);
  for (const search of [
    '?mode=__proto__',
    '?min=0',
    '?min=90&max=3',
    '?hide=abc',
    '?panic=Infinity',
    '?start=NaN',
    `?start=${now + MAX_START_DELAY + 1}`,
  ])
    assert.equal(parseSetup(search, now).valid, false);
});
test('invalid and stale saved sessions are rejected; older hunts migrate', () => {
  const game = createSession('classic', 30, now);
  for (const bad of [
    null,
    {},
    { ...game, mode: 'toString' },
    { ...game, mode: '__proto__' },
    { ...game, version: 9 },
    { ...game, baseSeconds: 0 },
    { ...game, baseSeconds: NaN },
    { ...game, cues: -1 },
    { ...game, cues: 1.5 },
    { ...game, huntAt: now + 90000 },
    { ...game, nextCueAt: now },
    { ...game, cycleAt: now + 90000 },
    { ...game, panicAnnounced: 'false' },
    { ...game, config: { min: 90, max: 3 } },
    { ...game, endAt: now + 99999 },
  ])
    assert.equal(validateSession(bad, now), null);
  assert.equal(validateSession(game, now + MAX_AGE + 1), null);
  assert.equal(validateSession(game, now - 2000), null);
  assert.deepEqual(validateSession(game, now), game);
  const legacy = {
    version: 1,
    mode: 'classic',
    baseSeconds: 30,
    createdAt: now,
    huntAt: now + 30000,
    cycleAt: now + 30000,
    nextCueAt: now + 60000,
    cues: 0,
    panicAnnounced: false,
  };
  assert.equal(validateSession(legacy, now).version, 2);
  assert.equal(validateSession(legacy, now).hideAnnounced, false);
  assert.equal(validateSession(legacy, now + 60000).hideAnnounced, true);
});
test('snapshot clamps progress and never returns negative remaining time', () => {
  const game = createSession('classic', 30, now);
  assert.equal(snapshot(game, now).left, 30);
  assert.equal(snapshot(game, now + 15000).progress, 0.5);
  assert.equal(snapshot(game, now + 45000).elapsed, 15);
  assert.equal(snapshot(game, now + 45000).left, 15);
  assert.equal(snapshot(game, now + 999999).left, 0);
  assert.equal(snapshot(game, now + 999999).progress, 1);
});
test('random selection is inclusive and formatting handles invalid input', () => {
  assert.equal(
    randomInt(15, 90, () => 0),
    15,
  );
  assert.equal(
    randomInt(15, 90, () => 0.999999),
    90,
  );
  assert.equal(
    randomInt(0, 3, () => 1),
    3,
  );
  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(59.1), '01:00');
  assert.equal(formatTime(120), '02:00');
  assert.equal(formatTime(-3), '00:00');
  assert.equal(formatTime(NaN), '00:00');
  assert.equal(formatTime(Infinity), '00:00');
  assert.throws(() => createSession('unknown', 30, now));
  assert.throws(() => createSession('classic', 121, now));
  assert.throws(() => createSession('classic', 2, now));
});
