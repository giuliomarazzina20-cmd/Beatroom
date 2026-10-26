export const INPUT_SEGMENTS = 24;
export const INPUT_CLIP_HOLD_MS = 2000;

export function inputSegments(db: number) {
  return Number.isFinite(db) ? Math.round((Math.max(-60, Math.min(0, db)) + 60) / 60 * INPUT_SEGMENTS) : 0;
}

export function inputClipUntil(clipping: boolean, now: number, previous: number) {
  return clipping ? now + INPUT_CLIP_HOLD_MS : previous;
}