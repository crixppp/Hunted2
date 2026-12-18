// Pure, wall-clock based game logic. No browser APIs, animation or audio here.
export const MODES = Object.freeze({
  classic: {
    name: 'Classic',
    min: 15,
    max: 90,
    panicAfter: 300,
    decay: 2,
    description: 'The original hunt. A slow burn into chaos.',
  },
  blitz: {
    name: 'Blitz',
    min: 10,
    max: 45,
    panicAfter: 180,
    decay: 3,
    description: 'Shorter intervals. Nowhere to settle.',
  },
  endurance: {
    name: 'Endurance',
    min: 30,
    max: 120,
    panicAfter: 480,
    decay: 2,
    description: 'Play the long game. Keep your nerve.',
  },
});
export const VERSION = 1;
export const HIDE_SECONDS = 30;
export const MAX_AGE = 24 * 60 * 60 * 1000;

export function formatTime(seconds) {
  const value = Number(seconds);
  const n = Number.isFinite(value) ? Math.max(0, Math.ceil(value)) : 0;
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
}

export function randomInt(min, max, random = Math.random) {
  return min + Math.min(max - min, Math.floor(Math.max(0, random()) * (max - min + 1)));
}

export function intervalAt(session, now) {
  const mode = MODES[session.mode];
  const seconds = Math.max(0, (now - session.huntAt) / 1000);
  if (seconds >= mode.panicAfter) return Math.max(0.4, 1 - (seconds - mode.panicAfter) / 700);
  return Math.max(3, session.baseSeconds - Math.floor(seconds / 60) * mode.decay);
}

export function createSession(mode, baseSeconds, now = Date.now(), hideSeconds = HIDE_SECONDS) {
  if (
    !Object.hasOwn(MODES, mode) ||
    !Number.isInteger(baseSeconds) ||
    baseSeconds < 3 ||
    baseSeconds > 120
  )
    throw new Error('Invalid game configuration');
  const huntAt = now + hideSeconds * 1000;
  return {
    version: VERSION,
    mode,
    baseSeconds,
    createdAt: now,
    huntAt,
    cycleAt: huntAt,
    nextCueAt: huntAt + baseSeconds * 1000,
    cues: 0,
    panicAnnounced: false,
  };
}

export function validateSession(value, now = Date.now()) {
  if (!value || value.version !== VERSION || !Object.hasOwn(MODES, value.mode)) return null;
  if (
    !['baseSeconds', 'createdAt', 'huntAt', 'cycleAt', 'nextCueAt', 'cues'].every((key) =>
      Number.isFinite(value[key]),
    )
  )
    return null;
  if (
    !Number.isInteger(value.baseSeconds) ||
    value.baseSeconds < 3 ||
    value.baseSeconds > 120 ||
    !Number.isInteger(value.cues) ||
    value.cues < 0
  )
    return null;
  if (value.createdAt > now + 1000 || now - value.createdAt > MAX_AGE) return null;
  if (value.huntAt < value.createdAt || value.huntAt > value.createdAt + HIDE_SECONDS * 1000)
    return null;
  if (
    value.cycleAt < value.huntAt ||
    value.cycleAt > Math.max(now, value.huntAt) + 1000 ||
    value.nextCueAt <= value.cycleAt ||
    value.nextCueAt - value.cycleAt > 120000
  )
    return null;
  if (typeof value.panicAnnounced !== 'boolean') return null;
  return {
    version: VERSION,
    mode: value.mode,
    baseSeconds: value.baseSeconds,
    createdAt: value.createdAt,
    huntAt: value.huntAt,
    cycleAt: value.cycleAt,
    nextCueAt: value.nextCueAt,
    cues: value.cues,
    panicAnnounced: value.panicAnnounced,
  };
}

// At most one cue per advance. A suspended tab never replays a backlog.
export function advance(session, now = Date.now()) {
  if (now < session.huntAt) return { changed: false, cue: false, panic: false };
  const panic =
    now - session.huntAt >= MODES[session.mode].panicAfter * 1000 && !session.panicAnnounced;
  if (panic) session.panicAnnounced = true;
  const cue = now >= session.nextCueAt;
  if (cue) {
    session.cues += 1;
    session.cycleAt = now;
    session.nextCueAt = now + intervalAt(session, now) * 1000;
  } else if (panic) {
    // Enter panic immediately, even if a long normal interval is still pending.
    session.cycleAt = now;
    session.nextCueAt = now + intervalAt(session, now) * 1000;
  }
  return { changed: cue || panic, cue, panic };
}

export function snapshot(session, now = Date.now()) {
  const hiding = now < session.huntAt;
  const elapsed = Math.max(0, (now - session.huntAt) / 1000);
  const panic = elapsed >= MODES[session.mode].panicAfter;
  const left = Math.max(0, ((hiding ? session.huntAt : session.nextCueAt) - now) / 1000);
  const duration = hiding
    ? (session.huntAt - session.createdAt) / 1000
    : (session.nextCueAt - session.cycleAt) / 1000;
  return {
    hiding,
    elapsed,
    panic,
    left,
    interval: intervalAt(session, now),
    progress: Math.max(0, Math.min(1, 1 - left / Math.max(0.1, duration))),
    panicIn: Math.max(0, MODES[session.mode].panicAfter - elapsed),
  };
}
