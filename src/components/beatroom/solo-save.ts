import { clampPreviewStart, cleanCaption } from "./freels";
import { THUMB_DEFAULT_AT, videoFrameThumb } from "./freel-thumb";
import { soloWordCues, type WordCue } from "./word-prompt";
import { supabase } from "@/integrations/supabase/client";
import { REC_BUCKET, isVideoMime, uploadRecording } from "./recorder";
import { renderSoloVideo } from "./solo-video";
import { encodeMp3 } from "./recording-export";
import { bufferRms, clampEdit, defaultEdit, exportKey, MIX_VERSION, renderSoloMix, reviewGains, verifyEncoded, versionTag, type SoloEdit } from "./solo-export";
import { RenderJobs } from "./solo-render-jobs";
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
export type SaveSnapshot = { takeId: string; name: string; /** Metadata only, like the name: never part of the media key. */ cover: string | null; /** Metadata only: start of the Home Freels loop, null = cover image. */ previewStart: number | null; /** Metadata only: optional caption. */ caption: string; /** Metadata only: words shown while recording, timed inside the trimmed video. */ words: WordCue[] | null; edit: SoloEdit; key: string; headphones: boolean; preroll: number; video: boolean; videoMirrored: boolean; audioBlob: Blob | null; videoBlob: Blob | null; beat: SoloTake["beat"] };
const sourceIds = new WeakMap<Blob, number>();
let sourceId = 0;
function blobVersion(blob: Blob | null | undefined) {
  if (!blob) return 0;
  let id = sourceIds.get(blob);
  if (id === undefined) { id = ++sourceId; sourceIds.set(blob, id); }
  return id;
}
export function snapshotTake(take: SoloTake): SaveSnapshot {
  const headphones = take.headphones !== false;
  const edit = clampEdit(take.edit ? { ...take.edit } : defaultEdit(take.musicalDuration), take.musicalDuration);
  const preroll = reviewPreroll(take).value;
  const videoMirrored = take.video?.mirrored === true;
  const key = [exportKey(take.id, take.beat.id, edit, headphones, preroll), take.beat.audioPath, blobVersion(take.audio?.blob), blobVersion(take.video?.blob), "mp3-192-video-avc-aac-or-vp8-opus-v1", ...(videoMirrored ? ["mirrored-frames-v1"] : [])].join(":");
  return Object.freeze({ takeId: take.id, name: (take.name ?? "").trim(), cover: take.cover ?? null, previewStart: take.video ? take.previewStart ?? null : null, caption: cleanCaption(take.caption), words: take.video && take.words.length ? soloWordCues(take.words, take.bpm, edit.trimStart, edit.trimEnd - edit.trimStart) : null, edit: Object.freeze(edit), key, headphones, preroll, video: !!take.video, videoMirrored, audioBlob: take.audio?.blob ?? null, videoBlob: take.video?.blob ?? null, beat: Object.freeze({ ...take.beat }) });
}

/** One cached render + one authorized upload per take version; a name-only change reuses both. */
const renders = new RenderJobs<SoloFile>();
const uploadCache = new Map<string, string>();
const thumbCache = new Map<string, string>();
const takePrefix = (takeId: string) => `${MIX_VERSION}:${takeId}:`;
/** Drops cached renders/uploads for one take (or the whole session) so memory stays flat. */
export function clearSaveCache(takeId?: string) {
  renders.clear(takeId ? takePrefix(takeId) : undefined);
  for (const map of [uploadCache, thumbCache]) {
    if (!takeId) { map.clear(); continue; }
    for (const k of [...map.keys()]) if (k.includes(`:${takePrefix(takeId)}`)) map.delete(k);
  }
}

/** Renders + encodes + verifies once per version (take + beat + edits); reused by Save, Save all and Post. */
export function prepareSoloFile(engine: SoloAudioEngine, take: SoloTake, snap: SaveSnapshot, onPhase?: (p: SavePhase, progress?: number | undefined) => void): Promise<SoloFile> {
 return renders.run(takePrefix(snap.takeId), snap.key, async () => {
  const timings: Record<string, number> = {};
  let at = performance.now();
  onPhase?.("preparing-audio");
  const beat = { ...(BEATS.find((b) => b.id === snap.beat.id) ?? { producer: "", genre: "", mood: "", duration: "" }), ...snap.beat, bpm: take.bpm };
  if (!snap.audioBlob?.size) throw new Error("render:The take isn't loaded yet.");
  let src = engine.reviewSources(take.id);
  if (!src) { await engine.prepareReview(snap.takeId, snap.audioBlob, { ...beat, audioPath: snap.beat.audioPath }); src = engine.reviewSources(snap.takeId); }
  if (!src) throw new Error("render:The take isn't loaded yet.");
  timings['decodeMs'] = performance.now() - at; at = performance.now();
  const mixed = await renderSoloMix({ voice: src.voice, beat: src.beat, edit: snap.edit, preroll: snap.preroll });
  timings['renderMs'] = performance.now() - at; at = performance.now();
  const g = reviewGains(snap.edit);
  let blob: Blob, mime: string, duration = mixed.duration;
  if (snap.video) {
    // A video take is saved only as a real video file; never silently downgraded to audio.
    if (!snap.videoBlob?.size) throw new Error("video:The recorded video is unavailable.");
    if ((g.voice > 0 || g.beat > 0) && bufferRms(mixed) < 1e-4) throw new Error("video:The final mix is silent.");
    onPhase?.("preparing-video");
    // The video encoder consumes the AudioBuffer directly: no unused MP3 encode/decode.
    blob = await renderSoloVideo(snap.videoBlob, mixed, snap.edit, snap.preroll, (p) => onPhase?.("preparing-video", p), snap.videoMirrored);
    mime = blob.type;
    timings['videoMs'] = performance.now() - at;
  } else {
    blob = await encodeMp3(mixed, undefined, (p) => onPhase?.("preparing-audio", p));
    timings['encodeMs'] = performance.now() - at; at = performance.now();
    const check = await verifyEncoded(blob, { duration: snap.edit.trimEnd - snap.edit.trimStart, silent: g.voice === 0 && g.beat === 0 }, (d) => engine.decode(d));
    timings['verifyMs'] = performance.now() - at;
    duration = check.duration; mime = "audio/mpeg";
  }
  onPhase?.(snap.video ? "preparing-video" : "preparing-audio");
  console.debug("[solo-export] prepared", { ...timings, duration, bytes: blob.size, mime });
  return { key: snap.key, blob, duration, mime };
 });
}

type AddSession = (s: { id: string; title: string; participants: string[]; beat: string; secs: number; date: string; visibility: "public" | "private"; audioPath: string | null; cover: string | null; previewStart: number | null; caption?: string; thumb?: string | null; words?: WordCue[] | null }, audio: { path: string; mime: string; participantIds: string[] }) => Promise<boolean>;

/** Upload (once per version) then upsert the take's single library row; retries resume where they failed. */
export async function persistSoloFile(deps: { uid: string; addSession: AddSession }, take: SoloTake, file: SoloFile, visibility: "public" | "private", title: string, onPhase?: (p: SavePhase) => void, cover: string | null = null, previewStart: number | null = null, extra: { caption?: string; words?: WordCue[] | null } = {}): Promise<{ key: string; path: string }> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("network:offline");
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("auth:not signed in");
  onPhase?.("uploading");
  const uploadAt = performance.now();
  const uploadKey = `${deps.uid}:${file.key}`;
  let path = uploadCache.get(uploadKey) ?? null;
  if (!path) {
    // Reopened, unchanged media already has an authorized upload. Renaming only updates metadata.
    path = take.saved?.key === file.key ? take.saved.path : await uploadRecording(deps.uid, `${take.id}-${versionTag(file.key)}`, file.blob, file.mime);
    uploadCache.set(uploadKey, path);
  }
  const uploadMs = performance.now() - uploadAt;
  onPhase?.("finalizing");
  const recordAt = performance.now();
  const effectiveVisibility = take.saved?.visibility === "public" ? "public" : visibility;
  const video = isVideoMime(file.mime);
  const start = video ? clampPreviewStart(previewStart, file.duration) : null;
  // The still every list shows before any video loads: read from the final file, so trims and mirroring are already in it.
  const thumbKey = `${file.key}:${start ?? "default"}`;
  let thumb = video ? thumbCache.get(thumbKey) ?? null : null;
  if (video && !thumb) { thumb = await videoFrameThumb(file.blob, start ?? THUMB_DEFAULT_AT).catch(() => null); if (thumb) thumbCache.set(thumbKey, thumb); }
  const ok = await deps.addSession({ id: take.id, title: title.trim(), participants: [], beat: take.beat.id, secs: Math.max(1, Math.round(file.duration)), date: "Just now", visibility: effectiveVisibility, audioPath: path, cover, previewStart: start, caption: extra.caption ?? "", thumb, words: video ? extra.words ?? null : null }, { path, mime: file.mime, participantIds: [deps.uid] });
  if (!ok) throw new Error("record:save failed");
  console.debug("[solo-export] persisted", { uploadAndVerifyMs: uploadMs, recordMs: performance.now() - recordAt, bytes: file.blob.size });
  const previous = take.saved?.path;
  if (previous && previous !== path && previous.startsWith(`${deps.uid}/`)) void supabase.storage.from(REC_BUCKET).remove([previous]);
  return { key: file.key, path };
}

/** One take through the real path: prepare → upload → library row, with per-phase timings. */
export async function saveSoloTake(deps: { engine: SoloAudioEngine; uid: string; addSession: AddSession }, take: SoloTake, snap: SaveSnapshot, visibility: "public" | "private", onPhase?: (p: SavePhase, progress?: number | undefined) => void): Promise<{ key: string; path: string }> {
  const t0 = performance.now();
  const file = await prepareSoloFile(deps.engine, take, snap, onPhase);
  const t1 = performance.now();
  const out = await persistSoloFile(deps, take, file, visibility, snap.name, onPhase, snap.cover, snap.previewStart, { caption: snap.caption, words: snap.words });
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
  | { type: "phase"; takeId: string; phase: SavePhase; progress?: number | undefined }
  | { type: "saved"; takeId: string; key: string; path: string }
  | { type: "failed"; takeId: string; message: string; detail: string };
export type SaveQueueResult = { saved: string[]; failed: { id: string; message: string }[]; aborted: boolean };

/**
 * Sequential queue (concurrency 1) so mobile devices never render several videos at once.
 * One take's failure never cancels the others; an auth failure suspends the rest as pending.
 */
export async function runSaveQueue(
  items: SaveQueueItem[],
  saveOne: (item: SaveQueueItem, onPhase: (p: SavePhase, progress?: number | undefined) => void) => Promise<{ key: string; path: string }>,
  onEvent: (e: SaveQueueEvent) => void,
): Promise<SaveQueueResult> {
  const saved: string[] = [], failed: { id: string; message: string }[] = [];
  for (const item of items) {
    try {
      const out = await saveOne(item, (phase, progress) => onEvent({ type: "phase", takeId: item.take.id, phase, progress }));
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
