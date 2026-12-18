import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODES,
  createSession,
  validateSession,
  advance,
  snapshot,
  intervalAt,
  randomInt,
  formatTime,
  MAX_AGE,
} from '../engine.js';
const now = 1800000000000;

test('every mode gives a full 30 second hiding phase before the first interval', () => {
  for (const mode of Object.keys(MODES)) {
    const game = createSession(mode, 30, now);
    assert.equal(game.huntAt, now + 30000);
    assert.equal(game.nextCueAt, now + 60000);
    assert.equal(snapshot(game, now + 29999).hiding, true);
    assert.equal(advance(game, now + 30000).cue, false);
    assert.equal(advance(game, now + 59999).cue, false);
    assert.equal(advance(game, now + 60000).cue, true);
    assert.equal(game.cues, 1);
  }
});
test('normal intervals shorten by mode and stop at three seconds', () => {
  const classic = createSession('classic', 30, now, 0);
  assert.equal(intervalAt(classic, now + 60000), 28);
  const short = createSession('classic', 3, now, 0);
  assert.equal(intervalAt(short, now + 120000), 3);
  const blitz = createSession('blitz', 30, now, 0);
  assert.equal(intervalAt(blitz, now + 60000), 27);
});
test('panic starts at the configured time, announces once, and respects the floor', () => {
  for (const [mode, config] of Object.entries(MODES)) {
    const game = createSession(mode, 30, now, 0);
    const panicAt = now + config.panicAfter * 1000;
    assert.equal(snapshot(game, panicAt - 1).panic, false);
    assert.equal(advance(game, panicAt).panic, true);
    assert.equal(intervalAt(game, panicAt), 1);
    assert.equal(advance(game, panicAt).panic, false);
    assert.equal(intervalAt(game, panicAt + 10000000), 0.4);
  }
});
test('panic interrupts a pending normal interval', () => {
  const game = createSession('classic', 90, now, 0);
  game.cycleAt = now + 290000;
  game.nextCueAt = now + 370000;
  assert.deepEqual(advance(game, now + 300000), { changed: true, cue: false, panic: true });
  assert.equal(game.nextCueAt, now + 301000);
});
test('reload after a long suspension emits at most one cue and schedules from now', () => {
  const game = createSession('classic', 30, now);
  const restored = validateSession(JSON.parse(JSON.stringify(game)), now + 240000);
  assert.ok(restored);
  assert.equal(advance(restored, now + 240000).cue, true);
  assert.equal(restored.cues, 1);
  assert.equal(restored.nextCueAt, now + 240000 + 24000);
  assert.equal(advance(restored, now + 240000).cue, false);
});
test('invalid and stale persisted sessions are rejected', () => {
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
  ])
    assert.equal(validateSession(bad, now), null);
  assert.equal(validateSession(game, now + MAX_AGE + 1), null);
  assert.equal(validateSession(game, now - 2000), null);
  assert.deepEqual(validateSession(game, now), game);
});
test('snapshot uses elapsed wall time, clamps progress, and never returns negative time', () => {
  const game = createSession('classic', 30, now);
  assert.equal(snapshot(game, now).left, 30);
  assert.equal(snapshot(game, now + 15000).progress, 0.5);
  assert.equal(snapshot(game, now + 45000).elapsed, 15);
  assert.equal(snapshot(game, now + 45000).left, 15);
  assert.equal(snapshot(game, now + 999999).left, 0);
  assert.equal(snapshot(game, now + 999999).progress, 1);
});
test('random selection covers both inclusive endpoints', () => {
  assert.equal(
    randomInt(15, 90, () => 0),
    15,
  );
  assert.equal(
    randomInt(15, 90, () => 0.99999999),
    90,
  );
  assert.equal(
    randomInt(0, 3, () => 0.75),
    3,
  );
  assert.equal(
    randomInt(0, 3, () => 1),
    3,
  );
});
test('time formatting handles boundaries and invalid values', () => {
  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(59.1), '01:00');
  assert.equal(formatTime(120), '02:00');
  assert.equal(formatTime(-3), '00:00');
  assert.equal(formatTime(NaN), '00:00');
  assert.equal(formatTime(Infinity), '00:00');
});
test('unsupported game configurations are rejected', () => {
  assert.throws(() => createSession('unknown', 30, now));
  assert.throws(() => createSession('classic', 121, now));
  assert.throws(() => createSession('classic', 2, now));
});
