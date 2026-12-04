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

/** Optional caption written by the author before posting; hashtags are written inside it. */
export const CAPTION_MAX = 300;
export const HASHTAG_MAX = 20;
const TAG = /#([\p{L}\p{N}_]{1,50})/gu;
/** What a save stores: trimmed, no runs of blank lines, never longer than the limit. */
export function cleanCaption(text: string | null | undefined): string {
  return [...(text ?? "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim()].slice(0, CAPTION_MAX).join("").trim();
}
/** Hashtags of a caption without "#", in writing order, each once whatever its capitals. */
export function captionHashtags(caption: string): string[] {
  const seen = new Set<string>(), out: string[] = [];
  for (const m of caption.matchAll(TAG)) {
    const tag = m[1] ?? "", key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key); out.push(tag);
    if (out.length === HASHTAG_MAX) break;
  }
  return out;
}
/** Caption split into plain text and hashtags, for display. */
export function captionParts(caption: string): { text: string; tag: boolean }[] {
  const out: { text: string; tag: boolean }[] = [];
  let at = 0;
  for (const m of caption.matchAll(TAG)) {
    const i = m.index ?? 0;
    if (i > at) out.push({ text: caption.slice(at, i), tag: false });
    out.push({ text: m[0], tag: true }); at = i + m[0].length;
  }
  if (at < caption.length) out.push({ text: caption.slice(at), tag: false });
  return out;
}

/**
 * The one still image of a Freel, shared by the Home card and the profile grid: with a video preview it is the
 * first frame of the chosen interval, otherwise the author's cover, then the saved frame of the video.
 */
export function freelThumb(post: { cover?: string | null; thumb?: string | null; previewStart?: number | null }): string | null {
  const loop = post.previewStart !== null && post.previewStart !== undefined;
  return (loop ? post.thumb ?? post.cover : post.cover ?? post.thumb) ?? null;
}

export type Box = { x: number; y: number; w: number; h: number };
/** Where the video picture sits inside its container: the whole container when it fills it, the letterboxed picture otherwise. */
export function videoBox(container: { w: number; h: number }, video: { w: number; h: number }, fit: "cover" | "contain"): Box {
  if (fit === "cover" || !(video.w > 0 && video.h > 0) || !(container.w > 0 && container.h > 0)) return { x: 0, y: 0, w: container.w, h: container.h };
  const scale = Math.min(container.w / video.w, container.h / video.h);
  const w = video.w * scale, h = video.h * scale;
  return { x: (container.w - w) / 2, y: (container.h - h) / 2, w, h };
}
/** Share of the video height around each dividing line where a tap only pauses or resumes. */
export const TAP_BAND = 0.2;
/** Frames stacked in a saved video: one per participant of a call (the recorder draws up to three), one for a solo take. */
export const freelFrames = (participants: number) => Math.min(3, Math.max(1, Math.floor(participants) || 1));
/**
 * What a tap at height y (0 = top of the picture, 1 = bottom) means. Around a line between two freestylers,
 * and anywhere on a single-person video, it toggles playback; elsewhere it selects the freestyler in that frame.
 */
export function tapZone(y: number, frames: number): { kind: "toggle" } | { kind: "frame"; index: number } {
  const n = freelFrames(frames);
  if (n === 1) return { kind: "toggle" };
  const at = Math.min(1, Math.max(0, y));
  for (let k = 1; k < n; k++) if (Math.abs(at - k / n) <= TAP_BAND / 2 + 1e-9) return { kind: "toggle" };
  return { kind: "frame", index: Math.min(n - 1, Math.floor(at * n)) };
}
/** Height (0–1 of the picture) where the words of a published Freel sit: the line between two freestylers; fixed for every viewer. */
export const wordLine = (frames: number) => { const n = freelFrames(frames); return n === 1 ? 0.67 : n === 2 ? 0.5 : 2 / 3; };
