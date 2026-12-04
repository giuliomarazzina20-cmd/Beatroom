import { FREESTYLE_WORDS } from "@/data/freestyleWords";

/** Pointer travel (px) after which a press on the word is a drag, not a tap. */
export const WORD_DRAG_PX = 6;
/** Full duration of one word change. */
export const WORD_FLIP_MS = 300;

export type Point = { x: number; y: number };
export type Size = { w: number; h: number };

export const isWordDrag = (dx: number, dy: number) => Math.hypot(dx, dy) > WORD_DRAG_PX;

/** Centre of the word moved inward only as far as needed to keep the whole word inside the area. */
export function clampWordCenter(center: Point, word: Size, area: Size): Point {
  const fit = (v: number, half: number, max: number) => half * 2 >= max ? max / 2 : Math.min(max - half, Math.max(half, v));
  return { x: fit(center.x, word.w / 2, area.w), y: fit(center.y, word.h / 2, area.h) };
}

/** Default centre in calls: horizontally centred, 67% down the video area. */
export const callWordCenter = (area: Size): Point => ({ x: area.w / 2, y: area.h * 0.67 });

/** Same cadence as Solo: a new word every 4 bars of the beat. */
export const wordGroupAt = (seconds: number, bpm: number) => bpm > 0 && seconds > 0 ? Math.floor(seconds * bpm / 60 / 16) : 0;

/** Call word derived from the shared beat and its position, so every participant reads the same word without extra signals. */
export function callWord(beatId: string, group: number, words: readonly string[] = FREESTYLE_WORDS): string {
  const n = words.length; if (!n) return "";
  let seed = 0;
  for (let i = 0; i < beatId.length; i++) seed = (seed * 31 + beatId.charCodeAt(i)) >>> 0;
  // A step coprime with the list length never repeats the previous word and visits every word.
  let step = 7; const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;
  while (n > 1 && gcd(step, n) !== 1) step++;
  return words[(seed + Math.max(0, group) * step) % n] ?? "";
}

/** A word and the moment (seconds of the saved recording) it appeared. */
export type WordCue = { t: number; w: string };
export const WORD_CUES_MAX = 400;
const cueTime = (t: number) => Math.round(Math.max(0, t) * 100) / 100;
/** Log of the words really shown while recording: a repeated word is one cue, time never goes back. */
export function addWordCue(cues: WordCue[], t: number, w: string): WordCue[] {
  const word = w.trim(), last = cues[cues.length - 1];
  if (!word || !Number.isFinite(t) || last?.w === word || cues.length >= WORD_CUES_MAX) return cues;
  return [...cues, { t: Math.max(cueTime(t), last?.t ?? 0), w: word }];
}
/** Solo: word g appears at bar 4g+1 of the beat; the saved video starts at trimStart, so earlier words fold onto its first second. */
export function soloWordCues(words: readonly string[], bpm: number, trimStart: number, duration: number): WordCue[] {
  if (!(bpm > 0) || !(duration > 0)) return [];
  let cues: WordCue[] = [];
  words.forEach((w, g) => {
    const t = g * 16 * 60 / bpm - Math.max(0, trimStart);
    if (t >= duration) return;
    if (t <= 0) cues = w.trim() ? [{ t: 0, w: w.trim() }] : cues; else cues = addWordCue(cues, t, w);
  });
  return cues;
}
/** Stored cues read back defensively: only well-formed entries, in time order. */
export function parseWordCues(value: unknown): WordCue[] | null {
  if (!Array.isArray(value)) return null;
  const out: WordCue[] = [];
  for (const x of value.slice(0, WORD_CUES_MAX)) {
    const t = (x as { t?: unknown } | null)?.t, w = (x as { w?: unknown } | null)?.w;
    if (typeof t === "number" && Number.isFinite(t) && t >= 0 && typeof w === "string" && w.trim() && w.length <= 60) out.push({ t: cueTime(t), w: w.trim() });
  }
  out.sort((a, b) => a.t - b.t);
  return out.length ? out : null;
}
/** The word on screen at a video time: the latest cue already reached, none before the first. */
export function wordAt(cues: readonly WordCue[] | null | undefined, time: number): string | null {
  let word: string | null = null;
  for (const c of cues ?? []) { if (c.t <= time + 0.05) word = c.w; else break; }
  return word;
}
