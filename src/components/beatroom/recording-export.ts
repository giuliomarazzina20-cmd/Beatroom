import { supabase } from "@/integrations/supabase/client";
import { REC_BUCKET } from "./recorder";

export const DOWNLOAD_ERROR = "Couldn’t download your freestyle. Try again.";

export function exportFormat(mime: string, path: string) {
  const type = mime.toLowerCase();
  if (type.startsWith("audio/mp4") && !type.includes("opus")) return { mime: "audio/mp4", ext: "m4a", reuse: true };
  if (type.startsWith("audio/mpeg") || (!type && /\.mp3$/i.test(path))) return { mime: "audio/mpeg", ext: "mp3", reuse: true };
  if (!type && /\.m4a$/i.test(path)) return { mime: "audio/mp4", ext: "m4a", reuse: true };
  return { mime: "audio/mpeg", ext: "mp3", reuse: false };
}

export function recordingFilename(title: string, ext: string) {
  const name = title.normalize("NFKC").replace(/[\u0000-\u001f<>:"/\\|?*]+/g, " ").trim().replace(/[\s.]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 100);
  return `Beatroom_${name || "Freestyle"}.${ext}`;
}

export async function prepareRecordingExport(path: string, mime: string | null | undefined, signal: AbortSignal): Promise<Blob> {
  // Storage authorizes the current account; never make the original public.
  const { signPlayback } = await import("@/lib/audio-playback.functions");
  const signed = await signPlayback({ data: { bucket: REC_BUCKET, path } }).then((r) => r.url, () => null);
  if (!signed) throw new Error("access");
  const response = await fetch(signed, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("fetch");
  const source = await response.blob();
  if (!source.size) throw new Error("empty");
  const format = exportFormat(mime || source.type, path);
  if (format.reuse) return new Blob([source], { type: format.mime });
  if ((mime || source.type).startsWith("video/mp4")) {
    const { extractM4a } = await import("./recording-m4a");
    try { const audio = await extractM4a(source); signal.throwIfAborted(); return audio; }
    catch { signal.throwIfAborted(); /* Non-AAC MP4 falls back to actual MP3 encoding. */ }
  }
  const context = new AudioContext();
  try {
    const audio = await context.decodeAudioData(await source.arrayBuffer());
    signal.throwIfAborted();
    // Decode only the original final mix (also for video), never re-mix or capture playback.
    return await encodeMp3(audio, signal);
  } finally { await context.close(); }
}

export async function deliverRecording(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; }
    catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; throw error; }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
/** Real MP3 encoding (lamejs in a worker, loaded only when needed). */
export function encodeMp3(audio: AudioBuffer, signal?: AbortSignal, onProgress?: (progress: number) => void): Promise<Blob> {
  const worker = new Worker(new URL("./recording-export.worker.ts", import.meta.url), { type: "module" });
  return new Promise<Blob>((resolve, reject) => {
    const finish = () => { worker.terminate(); signal?.removeEventListener("abort", abort); };
    const abort = () => { finish(); reject(new DOMException("Cancelled", "AbortError")); };
    signal?.addEventListener("abort", abort, { once: true });
    worker.onerror = () => { finish(); reject(new Error("encode")); };
    worker.onmessage = (event: MessageEvent<{ bytes?: ArrayBuffer[]; error?: string; progress?: number }>) => {
      if (event.data.progress !== undefined) { onProgress?.(event.data.progress); return; }
      finish();
      if (!event.data.bytes?.length) reject(new Error("encode"));
      else resolve(new Blob(event.data.bytes, { type: "audio/mpeg" }));
    };
    const channels = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, i) => audio.getChannelData(i).slice());
    worker.postMessage({ channels, sampleRate: audio.sampleRate }, channels.map((channel) => channel.buffer));
  });
}
