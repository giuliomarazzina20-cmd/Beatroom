import type { Session } from "./data";

export type FreestyleRecord = { id: string; user_id: string; title: string; participants: string[]; participant_ids: string[]; beat_key: string; secs: number; visibility: "public" | "private"; created_at?: string; audio_path: string | null; audio_mime: string | null; cover_url: string | null; /** Start second of the Home Freels loop; null = cover image or default frame. */ preview_start: number | null };
export const FREESTYLE_COLUMNS = "id,user_id,title,participants,participant_ids,beat_key,secs,visibility,created_at,audio_path,audio_mime,cover_url,preview_start";
export function toSession(x: FreestyleRecord): Session {
  return { id: x.id, ownerId: x.user_id, participantIds: x.participant_ids, title: x.title, participants: x.participants, beat: x.beat_key, secs: x.secs, visibility: x.visibility, audioPath: x.audio_path, mime: x.audio_mime, cover: x.cover_url ?? null, previewStart: x.preview_start ?? null, date: x.created_at ? new Date(x.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "Just now" };
}
export function sameFreestyle(a: FreestyleRecord | null, b: FreestyleRecord): boolean {
  return !!a && a.id === b.id && a.user_id === b.user_id && a.title === b.title && a.audio_path === b.audio_path && a.audio_mime === b.audio_mime && (a.cover_url ?? null) === (b.cover_url ?? null) && (a.preview_start ?? null) === (b.preview_start ?? null) && a.visibility === b.visibility && a.secs === b.secs && a.beat_key === b.beat_key && JSON.stringify(a.participants) === JSON.stringify(b.participants) && JSON.stringify(a.participant_ids) === JSON.stringify(b.participant_ids);
}
/** Read before retry, and read after an uncertain response. The stable take ID is the post ID. */
export async function persistFreestyle(record: FreestyleRecord, repo: { read: () => Promise<FreestyleRecord | null>; write: (r: FreestyleRecord) => Promise<FreestyleRecord | null> }): Promise<FreestyleRecord> {
  const existing = await repo.read();
  const desired = { ...record, visibility: existing?.visibility === "public" ? "public" as const : record.visibility };
  if (sameFreestyle(existing, desired)) return existing as FreestyleRecord;
  let result: FreestyleRecord | null = null;
  try { result = await repo.write(desired); } catch { /* Reconcile a response lost after commit. */ }
  if (!sameFreestyle(result, desired)) result = await repo.read();
  if (!sameFreestyle(result, desired) || !result) throw new Error("record:Publication could not be confirmed. Retry safely.");
  return result;
}