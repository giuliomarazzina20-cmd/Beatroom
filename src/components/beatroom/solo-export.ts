import { reviewSchedule } from "./solo-take";

/** Review edits. Timeline t = 0 is the first beat sample; trim is in that timeline. */
export type SoloEdit = { trimStart: number; trimEnd: number; timingMs: number; voice: number; beat: number };
export const TIMING_LIMIT_MS = 200;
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
  return { trimStart, trimEnd, timingMs: Number.isFinite(edit.timingMs) ? Math.max(-TIMING_LIMIT_MS, Math.min(TIMING_LIMIT_MS, Math.round(edit.timingMs))) : 0, voice: clamp(edit.voice), beat: clamp(edit.beat) };
}
/** Speaker takes contain acoustic microphone audio only: never add a second digital beat. */
export function modeEdit(edit: SoloEdit, headphones: boolean): SoloEdit {
  return headphones ? { ...edit } : { ...edit, timingMs: 0, beat: 0 };
}
export function reviewGains(edit: Pick<SoloEdit, "voice" | "beat">, headphones = true) {
  return { voice: MIX_HEADROOM * edit.voice, beat: headphones ? MIX_HEADROOM * edit.beat : 0 };
}
/** A temporary empty/invalid field never silently resets the current correction. */
export function parseTimingInput(value: string): number | null {
  if (!/^[+-]?\d+$/.test(value.trim())) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && Math.abs(n) <= TIMING_LIMIT_MS ? n : null;
}
/**
 * Single place where the automatic preroll and manual Voice timing combine.
 * Positive timing delays the voice: the voice file is read from an earlier position.
 */
export function effectivePreroll(preroll: number, timingMs: number) {
  return preroll - timingMs / 1000;
}
/** Plan for playing (Review) or rendering (export) the edited take from `from` up to trimEnd. */
export function editPlan(edit: SoloEdit, preroll: number, beatLength: number, from = edit.trimStart, headphones = true) {
  return reviewSchedule({ from: Math.max(edit.trimStart, from), length: edit.trimEnd, preroll: effectivePreroll(preroll, headphones ? edit.timingMs : 0), beatLength });
}
/** Identifies one exported version: changing take, beat, trim, timing or mix invalidates it. */
export function exportKey(takeId: string, beatId: string, edit: SoloEdit, headphones = true, preroll = 0) {
  const e = modeEdit(edit, headphones);
  return ["mix-v2", takeId, beatId, headphones ? "headphones" : "speakers", preroll, e.trimStart, e.trimEnd, e.timingMs, e.voice, e.beat].join(":");
}
export function versionTag(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

/** Offline render of exactly what Review plays: same plan, same gains, same looping beat. */
export async function renderSoloMix(input: { voice: AudioBuffer; beat: AudioBuffer; edit: SoloEdit; preroll: number; headphones?: boolean }): Promise<AudioBuffer> {
  const { voice, beat } = input;
  const headphones = input.headphones !== false;
  const edit = modeEdit(input.edit, headphones); // snapshot
  const sampleRate = beat.sampleRate;
  const plan = editPlan(edit, input.preroll, beat.duration, edit.trimStart, headphones);
  const frames = Math.round(plan.remaining * sampleRate);
  if (frames <= 0) throw new Error("The selected section is empty.");
  const Ctor = window.OfflineAudioContext ?? (window as typeof window & { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Ctor) throw new Error("This browser can't export audio.");
  const c = new Ctor(2, frames, sampleRate);
  const gains = reviewGains(edit, headphones);
  const limiter = createMixLimiter(c); limiter.connect(c.destination);
  const beatGain = c.createGain(); beatGain.gain.value = gains.beat; beatGain.connect(limiter);
  const voiceGain = c.createGain(); voiceGain.gain.value = gains.voice; voiceGain.connect(limiter);
  if (gains.beat > 0) {
    const b = c.createBufferSource(); b.buffer = beat; b.loop = true; b.connect(beatGain); b.start(0, plan.beatOffset);
  }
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
    for (let i = 0; i < d.length; i += 16) { const sample = d[i] ?? 0; sum += sample * sample; n++; }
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
