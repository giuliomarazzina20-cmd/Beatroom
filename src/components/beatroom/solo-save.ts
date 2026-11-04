import { supabase } from "@/integrations/supabase/client";
import { REC_BUCKET, uploadRecording } from "./recorder";
import { renderSoloVideo } from "./solo-video";
import { encodeMp3 } from "./recording-export";
import { clampEdit, defaultEdit, exportKey, modeEdit, renderSoloMix, reviewGains, verifyEncoded, versionTag, type SoloEdit } from "./solo-export";
import { reviewPreroll, type SoloTake } from "./solo-take";
import { BEATS } from "./data";
import type { SoloAudioEngine } from "./solo-audio";

/** Real save phases; none of them exposes byte/frame progress, so the UI stays indeterminate. */
export type SavePhase = "preparing-audio" | "preparing-video" | "uploading" | "finalizing";
export const phaseLabel = (p: SavePhase) =>
  p === "preparing-audio" ? "Preparing audio…" : p === "preparing-video" ? "Preparing video…" : p === "uploading" ? "Uploading…" : "Finalizing…";
export const SAVE_TAKE_ERROR = "Couldn't save your take. Try again.";
export const SAVE_VIDEO_ERROR = "Couldn't save your video. Try again.";

export type SoloFile = { key: string; blob: Blob; duration: number; mime: string };

/**
 * Frozen copy of everything one save needs. Late edits, renames or callbacks can never
 * change an in-flight save: the snapshot is taken when the operation starts.
 */
export type SaveSnapshot = { takeId: string; name: string; edit: SoloEdit; key: string; headphones: boolean; preroll: number; video: boolean };
export function snapshotTake(take: SoloTake): SaveSnapshot {
  const headphones = take.headphones !== false;
  const edit = modeEdit(clampEdit(take.edit ? { ...take.edit } : defaultEdit(take.musicalDuration, headphones), take.musicalDuration), headphones);
  const preroll = reviewPreroll(take).value;
  return { takeId: take.id, name: (take.name ?? "").trim(), edit, key: exportKey(take.id, take.beat.id, edit, headphones, preroll), headphones, preroll, video: !!take.video };
}

/** One cached render + one authorized upload per take version; a name-only change reuses both. */
const fileCache = new Map<string, SoloFile>();
const uploadCache = new Map<string, string>();
const takePrefix = (takeId: string) => `mix-v2:${takeId}:`;
/** Drops cached renders/uploads for one take (or the whole session) so memory stays flat. */
export function clearSaveCache(takeId?: string) {
  for (const map of [fileCache, uploadCache] as const) {
    if (!takeId) { map.clear(); continue; }
    for (const k of [...map.keys()]) if (k.startsWith(takePrefix(takeId))) map.delete(k);
  }
}

/** Renders + encodes + verifies once per version (take + beat + edits); reused by Save, Save all and Post. */
export async function prepareSoloFile(engine: SoloAudioEngine, take: SoloTake, snap: SaveSnapshot, onPhase?: (p: SavePhase) => void): Promise<SoloFile> {
  const cached = fileCache.get(snap.key);
  if (cached) return cached;
  const beat = BEATS.find((b) => b.id === take.beat.id);
  if (!beat) throw new Error("render:The beat for this take is unavailable.");
  if (!take.audio?.blob.size) throw new Error("render:The take isn't loaded yet.");
  let src = engine.reviewSources(take.id);
  if (!src) { await engine.prepareReview(take.id, take.audio.blob, beat); src = engine.reviewSources(take.id); }
  if (!src) throw new Error("render:The take isn't loaded yet.");
  onPhase?.("preparing-audio");
  const mixed = await renderSoloMix({ voice: src.voice, beat: src.beat, edit: snap.edit, preroll: snap.preroll, headphones: snap.headphones });
  const audioBlob = await encodeMp3(mixed);
  const g = reviewGains(snap.edit, snap.headphones);
  const check = await verifyEncoded(audioBlob, { duration: snap.edit.trimEnd - snap.edit.trimStart, silent: g.voice === 0 && g.beat === 0 }, (d) => engine.decode(d));
  let blob: Blob = audioBlob, mime = audioBlob.type || "audio/mpeg";
  if (snap.video) {
    // A video take is saved only as a real video file; never silently downgraded to audio.
    if (!take.video?.blob.size) throw new Error("video:The recorded video is unavailable.");
    onPhase?.("preparing-video");
    blob = await renderSoloVideo(take.video.blob, mixed, snap.edit, snap.preroll);
    mime = blob.type || mime;
  }
  const file = { key: snap.key, blob, duration: check.duration, mime };
  clearSaveCache(take.id); // older versions of this take are dropped before caching the new one
  fileCache.set(snap.key, file);
  return file;
}

type AddSession = (s: { id: string; title: string; participants: string[]; beat: string; secs: number; date: string; visibility: "public" | "private"; audioPath: string | null }, audio: { path: string; mime: string; participantIds: string[] }) => Promise<boolean>;

/** Upload (once per version) then upsert the take's single library row; retries resume where they failed. */
export async function persistSoloFile(deps: { uid: string; addSession: AddSession }, take: SoloTake, file: SoloFile, visibility: "public" | "private", title: string, onPhase?: (p: SavePhase) => void): Promise<{ key: string; path: string }> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("network:offline");
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("auth:not signed in");
  onPhase?.("uploading");
  let path = uploadCache.get(file.key) ?? null;
  if (!path) {
    // Reopened, unchanged media already has an authorized upload. Renaming only updates metadata.
    path = take.saved?.key === file.key ? take.saved.path : await uploadRecording(deps.uid, `${take.id}-${versionTag(file.key)}`, file.blob, file.mime);
    uploadCache.set(file.key, path);
  }
  onPhase?.("finalizing");
  const ok = await deps.addSession({ id: take.id, title: title.trim(), participants: [], beat: take.beat.id, secs: Math.max(1, Math.round(file.duration)), date: "Just now", visibility, audioPath: path }, { path, mime: file.mime, participantIds: [deps.uid] });
  if (!ok) throw new Error("record:save failed");
  const previous = take.saved?.path;
  if (previous && previous !== path && previous.startsWith(`${deps.uid}/`)) void supabase.storage.from(REC_BUCKET).remove([previous]);
  return { key: file.key, path };
}

/** One take through the real path: prepare → upload → library row, with per-phase timings. */
export async function saveSoloTake(deps: { engine: SoloAudioEngine; uid: string; addSession: AddSession }, take: SoloTake, snap: SaveSnapshot, visibility: "public" | "private", onPhase?: (p: SavePhase) => void): Promise<{ key: string; path: string }> {
  const t0 = performance.now();
  const file = await prepareSoloFile(deps.engine, take, snap, onPhase);
  const t1 = performance.now();
  const out = await persistSoloFile(deps, take, file, visibility, snap.name, onPhase);
  // Free decoded review buffers; the original blobs and edits stay on the take.
  deps.engine.discardReview();
  console.debug("[solo-save] take", take.id, { prepare: `${((t1 - t0) / 1000).toFixed(1)}s`, uploadAndRecord: `${((performance.now() - t1) / 1000).toFixed(1)}s`, duration: `${file.duration.toFixed(1)}s` });
  return out;
}

/** Auth/session failures are global: the queue stops instead of burning retries on every take. */
export function isAuthError(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  return m.startsWith("auth:") || m === "not signed in" || /^(upload|sign|verify):(401|403)/.test(m);
}

export type SaveQueueItem = { take: SoloTake; snap: SaveSnapshot };
export type SaveQueueEvent =
  | { type: "phase"; takeId: string; phase: SavePhase }
  | { type: "saved"; takeId: string; key: string; path: string }
  | { type: "failed"; takeId: string; message: string; detail: string };
export type SaveQueueResult = { saved: string[]; failed: { id: string; message: string }[]; aborted: boolean };

/**
 * Sequential queue (concurrency 1) so mobile devices never render several videos at once.
 * One take's failure never cancels the others; an auth failure suspends the rest as pending.
 */
export async function runSaveQueue(
  items: SaveQueueItem[],
  saveOne: (item: SaveQueueItem, onPhase: (p: SavePhase) => void) => Promise<{ key: string; path: string }>,
  onEvent: (e: SaveQueueEvent) => void,
): Promise<SaveQueueResult> {
  const saved: string[] = [], failed: { id: string; message: string }[] = [];
  for (const item of items) {
    try {
      const out = await saveOne(item, (phase) => onEvent({ type: "phase", takeId: item.take.id, phase }));
      saved.push(item.take.id);
      onEvent({ type: "saved", takeId: item.take.id, ...out });
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      console.error("[solo-save] take failed", item.take.id, detail);
      if (isAuthError(e)) return { saved, failed, aborted: true };
      const message = item.snap.video ? SAVE_VIDEO_ERROR : SAVE_TAKE_ERROR;
      failed.push({ id: item.take.id, message });
      onEvent({ type: "failed", takeId: item.take.id, message, detail });
    }
  }
  return { saved, failed, aborted: false };
}
