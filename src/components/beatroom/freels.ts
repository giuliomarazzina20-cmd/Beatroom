/** Rules for Freels: the Home showcase, its preview loop and the full-screen vertical player. */
export const SHOWCASE_MAX = 10;
export const PREVIEW_SECS = 10;
/** Share of the phone width left for the next card: one full card plus about half of the following one. */
export const SHOWCASE_VISIBLE_CARDS = 1.5;

/** Card width so that, after the left margin and one gap, exactly half of the second card is visible. */
export function showcaseCardWidth(viewport: number, margin = 20, gap = 12): number {
  return Math.max(0, (viewport - margin - gap) / SHOWCASE_VISIBLE_CARDS);
}

/** The loop the Home card plays: 10 seconds from the author's start, the whole video when shorter. */
export function previewWindow(start: number | null | undefined, duration: number): { from: number; to: number } {
  const d = Number.isFinite(duration) && duration > 0 ? duration : 0;
  if (d <= PREVIEW_SECS) return { from: 0, to: d };
  const from = Math.min(Math.max(0, Number.isFinite(start) ? (start as number) : 0), d - PREVIEW_SECS);
  return { from, to: from + PREVIEW_SECS };
}
/** Stored start: null = no video preview chosen; otherwise limited to the real length of the video. */
export function clampPreviewStart(start: number | null | undefined, duration: number): number | null {
  if (start === null || start === undefined || !Number.isFinite(start)) return null;
  return Math.round(previewWindow(start, duration).from * 100) / 100;
}
/** What a save writes: an explicit choice (number or null) wins; an unspecified one keeps the stored value. */
export function resolvePreviewStart(requested: number | null | undefined, existing: number | null | undefined): number | null {
  if (requested === undefined) return existing ?? null;
  return requested !== null && Number.isFinite(requested) && requested >= 0 ? requested : null;
}

/** The Freel opened by swiping past the last showcase card: the first one after the showcase, else the last card. */
export function freelAfterShowcase(ids: string[]): string | null {
  return ids[SHOWCASE_MAX] ?? ids[ids.length - 1] ?? null;
}
/** A new leftward drag that starts with the carousel already resting at its end; inertia from the previous swipe never qualifies. */
export function overscrollOpens(g: { atEnd: boolean; restedMs: number; dx: number; dy: number }): boolean {
  return g.atEnd && g.restedMs >= 180 && g.dx <= -56 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5;
}

/** One completed vertical gesture moves by exactly one Freel (1 = next, -1 = previous); a short drag returns (0). */
export function settlePage(dy: number, velocity: number, height: number, hasPrev: boolean, hasNext: boolean): -1 | 0 | 1 {
  const far = Math.abs(dy) > height * 0.2;
  const flick = Math.abs(velocity) > 0.45 && Math.abs(dy) > 24 && Math.sign(velocity) === Math.sign(dy);
  if (!far && !flick) return 0;
  if (dy < 0) return hasNext ? 1 : 0;
  return hasPrev ? -1 : 0;
}

/** Player order: the recommendation order of the showcase; a Freel opened from elsewhere (a message) goes first, once. */
export function orderFreels<T extends { id: string }>(feed: T[], pinned: T | null): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const x of pinned ? [pinned, ...feed] : feed) { if (!seen.has(x.id)) { seen.add(x.id); out.push(x); } }
  return out;
}
