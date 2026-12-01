import type { Beat } from "./data";

export type BeatInfoRow = { label: "BPM" | "Duration" | "Genre"; value: string };

/** Detail rows of the Home beat panel; a row is left out when the beat has no real value for it. */
export function beatInfoRows(b: Pick<Beat, "bpm" | "duration" | "genre">): BeatInfoRow[] {
  const rows: BeatInfoRow[] = [];
  if (Number.isFinite(b.bpm) && b.bpm > 0) rows.push({ label: "BPM", value: String(Math.round(b.bpm)) });
  const duration = (b.duration ?? "").trim();
  if (duration && !/^0?0:00$/.test(duration)) rows.push({ label: "Duration", value: duration });
  const genre = (b.genre ?? "").trim();
  if (genre) rows.push({ label: "Genre", value: genre });
  return rows;
}

/** Average shown next to the producer; null while nobody has rated the beat. */
export function ratingLabel(r: { avg: number; count: number }): string | null {
  return r.count > 0 && Number.isFinite(r.avg) ? r.avg.toFixed(1) : null;
}

export const SHEET_DISMISS_PX = 90;
/** A downward drag closes the panel; short or upward drags snap back. */
export const dismissesSheet = (dy: number) => dy >= SHEET_DISMISS_PX;
