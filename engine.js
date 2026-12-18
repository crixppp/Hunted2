// Pure game configuration and wall-clock timing. All durations are in seconds.
export const MODES = Object.freeze({
  classic: { name: 'Classic', min: 15, max: 90, panicAfter: 300, decay: 2 },
  blitz: { name: 'Blitz', min: 10, max: 45, panicAfter: 180, decay: 3 },
  endurance: { name: 'Endurance', min: 30, max: 120, panicAfter: 480, decay: 2 },
});
export const VERSION = 2;
export const HIDE_SECONDS = 30;
export const MAX_AGE = 24 * 60 * 60 * 1000;
export const MAX_START_DELAY = 60 * 60 * 1000;
export const PANIC_TRANSITION = 120;

export function configFor(mode, overrides = {}) {
  if (!Object.hasOwn(MODES, mode) || !overrides || typeof overrides !== 'object')
    throw new Error('Invalid game settings');
  const preset = MODES[mode];
  const config = {
    hideSeconds: HIDE_SECONDS,
    min: preset.min,
    max: preset.max,
    panicAfter: preset.panicAfter,
    roundSeconds: 0,
  };
  for (const key of Object.keys(config))
    if (Object.hasOwn(overrides, key)) config[key] = overrides[key];
  const ranges = {
    hideSeconds: [0, 120],
    min: [3, 120],
    max: [3, 120],
    panicAfter: [60, 1800],
    roundSeconds: [0, 3600],
  };
  for (const [key, [min, max]] of Object.entries(ranges)) {
    if (!Number.isInteger(config[key]) || config[key] < min || config[key] > max)
      throw new Error(`Invalid ${key}`);
  }
  if (config.min > config.max || (config.roundSeconds !== 0 && config.roundSeconds < 60))
    throw new Error('Invalid game settings');
  return config;
}
export function isCustom(mode, config) {
  return JSON.stringify(configFor(mode, config)) !== JSON.stringify(configFor(mode));
}
export function rulesKey(mode, config) {
  return `${mode}:${Object.values(configFor(mode, config)).join(':')}`;
}
export function formatTime(seconds) {
  const value = Number(seconds);
  const n = Number.isFinite(value) ? Math.max(0, Math.ceil(value)) : 0;
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
}
export function randomInt(min, max, random = Math.random) {
  return min + Math.min(max - min, Math.floor(Math.max(0, random()) * (max - min + 1)));
}
export function intervalAt(session, now) {
  const seconds = Math.max(0, (now - session.huntAt) / 1000);
  const { panicAfter } = session.config;
  const decay = MODES[session.mode].decay;
  const normal = Math.max(3, session.baseSeconds - Math.floor(seconds / 60) * decay);
  if (seconds < panicAfter) return normal;
  const entry = Math.max(3, session.baseSeconds - Math.floor((panicAfter - 0.001) / 60) * decay);
  const elapsed = seconds - panicAfter;
  if (elapsed < PANIC_TRANSITION) return entry + (1 - entry) * (elapsed / PANIC_TRANSITION);
  return Math.max(0.4, 1 - (elapsed - PANIC_TRANSITION) / 700);
}
export function createSession(mode, baseSeconds, now = Date.now(), options = {}) {
  const config = configFor(mode, options.config);
  if (!Number.isInteger(baseSeconds) || baseSeconds < 3 || baseSeconds > 120)
    throw new Error('Invalid interval');
  const startAt = options.startAt ?? now;
  if (!Number.isSafeInteger(startAt) || startAt < now || startAt > now + MAX_START_DELAY)
    throw new Error('Invalid start time');
  const huntAt = startAt + config.hideSeconds * 1000;
  return {
    version: VERSION,
    mode,
    config,
    baseSeconds,
    createdAt: now,
    startAt,
    huntAt,
    endAt: config.roundSeconds ? huntAt + config.roundSeconds * 1000 : null,
    cycleAt: huntAt,
    nextCueAt: huntAt + baseSeconds * 1000,
    cues: 0,
    hideAnnounced: false,
    panicAnnounced: false,
  };
}
export function validateSession(value, now = Date.now()) {
  if (!value || ![1, VERSION].includes(value.version) || !Object.hasOwn(MODES, value.mode))
    return null;
  const legacy = value.version === 1;
  if (!legacy && (!value.config || typeof value.config !== 'object')) return null;
  let config;
  try {
    config = configFor(value.mode, legacy ? {} : value.config);
  } catch {
    return null;
  }
  const startAt = legacy ? value.createdAt : value.startAt;
  const endAt = config.roundSeconds ? value.huntAt + config.roundSeconds * 1000 : null;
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
  if (
    !Number.isSafeInteger(startAt) ||
    startAt < value.createdAt ||
    startAt > value.createdAt + MAX_START_DELAY
  )
    return null;
  if (value.huntAt !== startAt + config.hideSeconds * 1000 || (!legacy && value.endAt !== endAt))
    return null;
  if (
    value.cycleAt < value.huntAt ||
    value.cycleAt > Math.max(now, value.huntAt) + 1000 ||
    value.nextCueAt <= value.cycleAt ||
    value.nextCueAt - value.cycleAt > 120000
  )
    return null;
  if (
    typeof value.panicAnnounced !== 'boolean' ||
    (!legacy && typeof value.hideAnnounced !== 'boolean')
  )
    return null;
  return {
    version: VERSION,
    mode: value.mode,
    config,
    baseSeconds: value.baseSeconds,
    createdAt: value.createdAt,
    startAt,
    huntAt: value.huntAt,
    endAt,
    cycleAt: value.cycleAt,
    nextCueAt: value.nextCueAt,
    cues: value.cues,
    hideAnnounced: legacy ? now >= value.huntAt : value.hideAnnounced,
    panicAnnounced: value.panicAnnounced,
  };
}
// Deadlines take priority; never replay a backlog of cues or phase alerts.
export function advance(session, now = Date.now()) {
  if (session.endAt !== null && now >= session.endAt)
    return { changed: false, cue: false, hide: false, panic: false, finished: true };
  if (now < session.huntAt)
    return { changed: false, cue: false, hide: false, panic: false, finished: false };
  const hide = !session.hideAnnounced;
  const panic = now - session.huntAt >= session.config.panicAfter * 1000 && !session.panicAnnounced;
  session.hideAnnounced = true;
  if (panic) session.panicAnnounced = true;
  const cue = now >= session.nextCueAt;
  if (cue) {
    session.cues += 1;
    session.cycleAt = now;
    session.nextCueAt = now + intervalAt(session, now) * 1000;
  }
  // Preserve the pending cue when panic begins, avoiding an abrupt timing jump.
  return { changed: cue || hide || panic, cue, hide, panic, finished: false };
}
export function snapshot(session, now = Date.now()) {
  const scheduled = now < session.startAt;
  const hiding = !scheduled && now < session.huntAt;
  const finished = session.endAt !== null && now >= session.endAt;
  const effectiveNow = finished ? session.endAt : now;
  const elapsed = Math.max(0, (effectiveNow - session.huntAt) / 1000);
  const panic = !scheduled && !hiding && elapsed >= session.config.panicAfter;
  const target = scheduled ? session.startAt : hiding ? session.huntAt : session.nextCueAt;
  const left = finished ? 0 : Math.max(0, (target - now) / 1000);
  const duration = scheduled
    ? (session.startAt - session.createdAt) / 1000
    : hiding
      ? session.config.hideSeconds
      : (session.nextCueAt - session.cycleAt) / 1000;
  return {
    scheduled,
    hiding,
    finished,
    elapsed,
    panic,
    left,
    interval: intervalAt(session, effectiveNow),
    progress: Math.max(0, Math.min(1, 1 - left / Math.max(0.1, duration))),
    panicIn: Math.max(0, session.config.panicAfter - elapsed),
    roundLeft:
      session.endAt === null
        ? null
        : Math.max(0, (session.endAt - Math.max(now, session.huntAt)) / 1000),
  };
}
