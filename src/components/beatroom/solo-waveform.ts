/** Pure helpers shared by MirroredWaveform, Recording and Review (one time mapping for audio and picture). */
export const WAVE_FLOOR_DB = -50;

/** Peak (linear, 0..1+) → fraction of the half height. null = not recorded (draw nothing). */
export function peakFraction(peak: number | null): number | null {
  if (peak === null || !Number.isFinite(peak)) return null;
  const db = peak > 0 ? 20 * Math.log10(peak) : -Infinity;
  if (db <= WAVE_FLOOR_DB) return 0; // captured but quiet: caller draws the ~2px minimum
  return Math.min(1, (db - WAVE_FLOOR_DB) / -WAVE_FLOOR_DB);
}

/** Bar numbers to label: four evenly spaced markers adapted to 8/16/32 bars. */
export function barMarkers(bars: number) {
  const step = Math.max(1, Math.round(bars / 4));
  return Array.from({ length: Math.ceil(bars / step) }, (_, i) => i * step + 1);
}

/**
 * Peak of the recorded voice per musical beat. Timeline t = 0 is the first beat sample;
 * voice file position = t + preroll (same convention as reviewSchedule). Beats beyond the
 * musical duration or outside the file are null (not recorded), distinct from captured silence (0).
 */
export function voicePeaksFrom(channels: Float32Array[], sampleRate: number, preroll: number, bpm: number, totalBeats: number, musicalDuration: number): (number | null)[] {
  const beatSec = 60 / bpm;
  const length = channels[0]?.length ?? 0;
  return Array.from({ length: totalBeats }, (_, i) => {
    const t0 = i * beatSec, t1 = Math.min((i + 1) * beatSec, musicalDuration);
    if (t1 <= t0) return null;
    const from = Math.max(0, Math.floor((t0 + preroll) * sampleRate)), to = Math.min(length, Math.floor((t1 + preroll) * sampleRate));
    if (to <= from) return null;
    let peak = 0;
    for (const d of channels) for (let s = from; s < to; s++) { const v = Math.abs(d[s] ?? 0); if (v > peak) peak = v; }
    return peak;
  });
}

/**
 * Snaps a trim handle to musical beat boundaries. The real end of a take stopped mid-beat is
 * also a valid end point. Handles never cross and the selection is never empty.
 */
export function snapTrim(edge: "start" | "end", t: number, beatSec: number, length: number, other: number) {
  if (length <= 0) return 0;
  const gap = Math.min(beatSec, length);
  const boundaries: number[] = [];
  for (let b = 0; b * beatSec < length - 1e-6; b++) boundaries.push(b * beatSec);
  boundaries.push(length);
  const allowed = boundaries.filter((b) => edge === "start" ? b <= other - gap + 1e-6 : b >= other + gap - 1e-6);
  if (!allowed.length) return edge === "start" ? 0 : length;
  return allowed.reduce((best, b) => Math.abs(b - t) < Math.abs(best - t) ? b : best, allowed[0]!);
}
