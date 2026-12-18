import { MODES, configFor, MAX_AGE, MAX_START_DELAY } from './engine.js';
const fields = {
  hide: 'hideSeconds',
  min: 'min',
  max: 'max',
  panic: 'panicAfter',
  limit: 'roundSeconds',
};
export function setupLink(base, mode, config, startAt = null) {
  const safe = configFor(mode, config);
  const url = new URL('./', base);
  url.searchParams.set('mode', mode);
  url.searchParams.set('role', 'prey');
  for (const [param, key] of Object.entries(fields)) url.searchParams.set(param, String(safe[key]));
  if (startAt !== null) url.searchParams.set('start', String(startAt));
  return url;
}
export function parseSetup(search, now = Date.now()) {
  const params = new URLSearchParams(search);
  const mode = params.get('mode') || 'classic';
  const shared = params.get('role') === 'prey';
  try {
    if (!Object.hasOwn(MODES, mode)) throw new Error('Invalid mode');
    const overrides = {};
    for (const [param, key] of Object.entries(fields)) {
      if (params.has(param)) {
        const value = params.get(param);
        if (!/^\d+$/.test(value)) throw new Error('Invalid settings');
        overrides[key] = Number(value);
      }
    }
    const config = configFor(mode, overrides);
    let startAt = null;
    if (params.has('start')) {
      const raw = params.get('start');
      if (!/^\d+$/.test(raw)) throw new Error('Invalid start time');
      startAt = Number(raw);
      if (
        !Number.isSafeInteger(startAt) ||
        startAt < now - MAX_AGE ||
        startAt > now + MAX_START_DELAY
      )
        throw new Error('Invalid start time');
    }
    return { valid: true, shared, mode, config, startAt };
  } catch {
    return { valid: false, shared, mode: 'classic', config: configFor('classic'), startAt: null };
  }
}
