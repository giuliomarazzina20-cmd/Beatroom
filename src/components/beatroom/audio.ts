import { supabase } from "@/integrations/supabase/client";

export const AUDIO_BUCKET = "beat-audio";
export const MAX_AUDIO_BYTES = 200 * 1024 * 1024;
export const AUDIO_ACCEPT = "audio/wav,audio/x-wav,audio/wave,audio/mpeg,.wav,.mp3";
/** Retained by the existing form across retry; a different file gets a different receipt. */
export type BeatUploadReceipt = { id: string; path: string; uploaded: boolean };
const receipts = new WeakMap<File, Map<string, BeatUploadReceipt>>();
export function beatUploadReceipt(uid: string, file: File, ext: string): BeatUploadReceipt {
  let users = receipts.get(file);
  if (!users) { users = new Map(); receipts.set(file, users); }
  let receipt = users.get(uid);
  if (!receipt) { const id = crypto.randomUUID(); receipt = { id, path: `${uid}/${id}/${crypto.randomUUID()}.${ext}`, uploaded: false }; users.set(uid, receipt); }
  return receipt;
}
export function forgetBeatUpload(uid: string, file: File) { receipts.get(file)?.delete(uid); }
/** Authorize and check the real object before reusing an earlier upload. */
export async function verifyBeatUpload(path: string, size: number): Promise<boolean> {
  const { data, error } = await supabase.storage.from(AUDIO_BUCKET).info(path);
  if (error || !data) throw new Error("Couldn't verify the uploaded beat. Retry when connected.");
  return Number(data.size) === size;
}

/** Native file providers may report empty/generic/incorrect MIME. Normalize by extension;
 * storage still enforces its existing server-side MIME, size and access restrictions. */
export function validateAudio(f: File): { ok: true; mime: string; ext: "wav" | "mp3" } | { ok: false; error: string } {
  const ext = f.name.toLowerCase().split(".").pop();
  if (ext === "wav") return size(f) ?? { ok: true, mime: "audio/wav", ext: "wav" };
  if (ext === "mp3") return size(f) ?? { ok: true, mime: "audio/mpeg", ext: "mp3" };
  return { ok: false, error: "Unsupported audio format. Upload a WAV or MP3 file." };
}
function size(f: File) {
  return f.size > MAX_AUDIO_BYTES ? { ok: false as const, error: "This file is too large. Maximum size is 200 MB." } : null;
}

export const fmtBytes = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Reads real duration from the file's metadata; null if the browser can't decode it. */
export function detectDuration(f: File): Promise<number | null> {
  return new Promise((res) => {
    const url = URL.createObjectURL(f);
    const a = new Audio();
    let settled = false;
    const done = (v: number | null) => {
      if (settled) return;
      settled = true; clearTimeout(timeout); a.onloadedmetadata = null; a.onerror = null;
      a.removeAttribute("src"); a.load(); URL.revokeObjectURL(url); res(v);
    };
    a.preload = "metadata";
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) && a.duration > 0 ? Math.round(a.duration) : null);
    a.onerror = () => done(null);
    const timeout = setTimeout(() => done(null), 8000);
    a.src = url;
  });
}

/** Streams the file to storage with real progress (the file is not read into memory). */
export async function uploadAudio(path: string, f: File, mime: string, onProgress: (p: number) => void): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Not signed in");
  const url = `${import.meta.env['VITE_SUPABASE_URL']}/storage/v1/object/${AUDIO_BUCKET}/${path}`;
  await new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", url);
    x.setRequestHeader("Authorization", `Bearer ${token}`);
    x.setRequestHeader("apikey", import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'] as string);
    x.setRequestHeader("Content-Type", mime);
    x.setRequestHeader("x-upsert", "false");
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress((e.loaded / e.total) * 100); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(`Upload failed (${x.status}): ${x.responseText}`)));
    x.onerror = () => reject(new Error("Network error during upload"));
    x.timeout = 180000;
    x.ontimeout = () => reject(new Error("Upload timed out. Your file is still here."));
    x.send(f);
  });
}

const cache = new Map<string, { url: string; exp: number }>();
/** Signed playback URL (bucket is private; any signed-in user may read). */
export async function audioUrl(path: string): Promise<string | null> {
  const c = cache.get(path);
  if (c && c.exp > Date.now()) return c.url;
  const { signPlayback } = await import("@/lib/audio-playback.functions");
  const url = await signPlayback({ data: { bucket: AUDIO_BUCKET, path } }).then((r) => r.url, () => null);
  if (!url) { console.error("[audio] signed URL failed", path); return null; }
  cache.set(path, { url, exp: Date.now() + 1000 * 60 * 25 });
  return url;
}
