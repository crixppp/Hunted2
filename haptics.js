// Distinct patterns for a reveal cue, the end of hiding, and panic entry.
export const PATTERNS = Object.freeze({
  cue: [100],
  hunt: [60, 80, 60],
  panic: [140, 80, 140, 80, 240],
});
export function vibratePhase(kind, enabled = true) {
  if (!enabled || !navigator.vibrate) return false;
  try {
    return navigator.vibrate(PATTERNS[kind] || PATTERNS.cue);
  } catch {
    return false;
  }
}
