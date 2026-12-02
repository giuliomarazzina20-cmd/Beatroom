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
