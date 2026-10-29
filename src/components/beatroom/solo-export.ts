import { reviewSchedule } from "./solo-take";

/** Review edits. Timeline t = 0 is the first beat sample; trim is in that timeline. */
export type SoloEdit = { trimStart: number; trimEnd: number; timingMs: number; voice: number; beat: number };
export const TIMING_LIMIT_MS = 500;
export const TIMING_STEP_MS = 2;
/** Fixed headroom applied to both sources before the shared limiter (Review playback and export alike). */
export const MIX_HEADROOM = .9;
/** Initial Review mix for a take without edits. */
export const DEFAULT_MIX = { voice: .85, beat: .7 } as const;
/** Same safety limiter on the summed mix in Review and export, so two loud sources never clip. */
export function createMixLimiter(c: BaseAudioContext) {
  const l = c.createDynamicsCompressor();
  l.threshold.value = -1; l.knee.value = 0; l.ratio.value = 20; l.attack.value = .003; l.release.value = .1;
  return l;
}

export function defaultEdit(length: number, headphones = true): SoloEdit {
  // Without headphones the mic already captured the beat from the speakers: play the take as-is
  // (beat layer off) and let the single Volume control drive the whole recording.
  return { trimStart: 0, trimEnd: Math.max(0, length), timingMs: 0, voice: headphones ? DEFAULT_MIX.voice : 1, beat: headphones ? DEFAULT_MIX.beat : 0 };
}
export function clampEdit(edit: SoloEdit, length: number): SoloEdit {
  const trimEnd = Math.max(0, Math.min(length, edit.trimEnd));
  const trimStart = Math.max(0, Math.min(trimEnd, edit.trimStart));
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return { trimStart, trimEnd, timingMs: Math.max(-TIMING_LIMIT_MS, Math.min(TIMING_LIMIT_MS, Math.round(edit.timingMs))), voice: clamp(edit.voice), beat: clamp(edit.beat) };
}
export function reviewGains(edit: Pick<SoloEdit, "voice" | "beat">, voiceBoost = 1) {
  return { voice: MIX_HEADROOM * edit.voice * voiceBoost, beat: MIX_HEADROOM * edit.beat };
}
/** Target loudness of the sung/rapped parts (RMS of non-silent blocks) so the voice sits on top of the beat. */
export const VOICE_TARGET_DB = -14;
export const VOICE_MAX_BOOST = 12;
/**
 * Automatic voice level for a take: measured once from the original recording (never modified),
 * used identically by Review playback and export. Only boosts quiet voices; the limiter catches peaks.
 */
export function voiceBoostFor(channels: Float32Array[], sampleRate: number) {
  const block = Math.max(1, Math.round(sampleRate * .05));
  const len = channels[0]?.length ?? 0;
  const energies: number[] = [];
  for (let i = 0; i < len; i += block) {
    let sum = 0, n = 0;
    for (const d of channels) for (let s = i; s < Math.min(len, i + block); s += 4) { const v = d[s] ?? 0; sum += v * v; n++; }
    if (n) energies.push(Math.sqrt(sum / n));
  }
  const active = energies.filter((e) => e > 10 ** (-50 / 20));
  if (!active.length) return 1;
  active.sort((a, b) => a - b);
  const loud = active.slice(Math.floor(active.length * .5)); // louder half = actual voice, not room noise
  const rms = Math.sqrt(loud.reduce((a, e) => a + e * e, 0) / loud.length);
  return Math.max(1, Math.min(VOICE_MAX_BOOST, 10 ** (VOICE_TARGET_DB / 20) / rms));
}
/**
 * Single place where the automatic preroll and manual Voice timing combine.
 * Positive timing delays the voice: the voice file is read from an earlier position.
 */
export function effectivePreroll(preroll: number, timingMs: number) {
  return preroll - timingMs / 1000;
}
/** Plan for playing (Review) or rendering (export) the edited take from `from` up to trimEnd. */
export function editPlan(edit: SoloEdit, preroll: number, beatLength: number, from = edit.trimStart) {
  return reviewSchedule({ from: Math.max(edit.trimStart, from), length: edit.trimEnd, preroll: effectivePreroll(preroll, edit.timingMs), beatLength });
}
/** Identifies one exported version: changing take, beat, trim, timing or mix invalidates it. */
export function exportKey(takeId: string, beatId: string, edit: SoloEdit) {
  const r = (v: number) => Math.round(v * 1000);
  return [takeId, beatId, r(edit.trimStart), r(edit.trimEnd), Math.round(edit.timingMs), r(edit.voice), r(edit.beat)].join(":");
}
export function versionTag(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

/** Offline render of exactly what Review plays: same plan, same gains, same looping beat. */
export async function renderSoloMix(input: { voice: AudioBuffer; beat: AudioBuffer; edit: SoloEdit; preroll: number; voiceBoost?: number }): Promise<AudioBuffer> {
  const { voice, beat } = input;
  const edit = { ...input.edit }; // snapshot
  const sampleRate = beat.sampleRate;
  const plan = editPlan(edit, input.preroll, beat.duration);
  const frames = Math.round(plan.remaining * sampleRate);
  if (frames <= 0) throw new Error("The selected section is empty.");
  const Ctor = window.OfflineAudioContext ?? (window as typeof window & { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Ctor) throw new Error("This browser can't export audio.");
  const c = new Ctor(2, frames, sampleRate);
  const gains = reviewGains(edit, input.voiceBoost ?? 1);
  const limiter = createMixLimiter(c); limiter.connect(c.destination);
  const beatGain = c.createGain(); beatGain.gain.value = gains.beat; beatGain.connect(limiter);
  const voiceGain = c.createGain(); voiceGain.gain.value = gains.voice; voiceGain.connect(limiter);
  const b = c.createBufferSource(); b.buffer = beat; b.loop = true; b.connect(beatGain); b.start(0, plan.beatOffset);
  if (plan.voiceDelay < plan.remaining && plan.voiceOffset < voice.duration) {
    const v = c.createBufferSource(); v.buffer = voice; v.connect(voiceGain);
    v.start(plan.voiceDelay, plan.voiceOffset, plan.remaining - plan.voiceDelay);
  }
  return await c.startRendering();
}

export function bufferRms(buffer: AudioBuffer) {
  let sum = 0, n = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const d = buffer.getChannelData(ch);
    for (let i = 0; i < d.length; i += 16) { sum += d[i]! * d[i]!; n++; }
  }
  return n ? Math.sqrt(sum / n) : 0;
}

/** Decodes the encoded file and checks it is a real, complete, non-silent mix. */
export async function verifyEncoded(blob: Blob, expected: { duration: number; silent: boolean }, decode: (data: ArrayBuffer) => Promise<AudioBuffer>) {
  if (!blob.size) throw new Error("The exported file is empty.");
  let decoded: AudioBuffer;
  try { decoded = await decode(await blob.arrayBuffer()); } catch { throw new Error("The exported file couldn't be decoded."); }
  // MP3 adds encoder delay/padding (a few frames); anything beyond that is a broken export.
  if (Math.abs(decoded.duration - expected.duration) > .12) throw new Error("The exported file has the wrong length.");
  const rms = bufferRms(decoded);
  if (!expected.silent && rms < 1e-4) throw new Error("The exported file is silent.");
  return { duration: decoded.duration, rms };
}
