import { supabase } from "@/integrations/supabase/client";

export const REC_BUCKET = "freestyle-audio";

/**
 * Real session recorder: mixes the shared beat <audio>, my mic and every remote voice
 * into one track with WebAudio + MediaRecorder. The beat element is routed through the
 * context once (and kept routed to the speakers) so it is mixed in exactly once.
 */
let ctx: AudioContext | null = null;
const elSources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

function context() {
  if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  return ctx;
}

/** iPhone/iPad suspend WebAudio when the screen locks, so there the beat stays on the native player. */
export const isIOS = () => typeof navigator !== "undefined" && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

/**
 * Beat mastering chain (routed once per element): gentle make-up gain into a fast,
 * transparent peak limiter so beats sound louder and even without clipping.
 * gain 1.4 (~+3 dB) → limiter at -1.5 dBFS (ratio 20, hard knee). Returns the raw source
 * so the recorder can mix the beat pre-limiter.
 */
export function beatChain(el: HTMLMediaElement): MediaElementAudioSourceNode {
  const ac = context();
  let src = elSources.get(el);
  if (src) return src;
  src = ac.createMediaElementSource(el);
  const g = ac.createGain(); g.gain.value = 1.4;
  const lim = ac.createDynamicsCompressor();
  lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
  src.connect(g); g.connect(lim); lim.connect(ac.destination);
  elSources.set(el, src);
  return src;
}
/** Desktop/Android: route the beat through the mastering chain and wake the audio engine. */
export function enhanceBeat(el: HTMLMediaElement | null) {
  if (!el || isIOS()) return;
  try { beatChain(el); const ac = context(); if (ac.state !== "running") void ac.resume(); } catch (e) { console.warn("[audio] enhance", e); }
}

export function recMime(): string {
  const c = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/aac"];
  if (typeof MediaRecorder === "undefined") return "";
  return c.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
}
export const extFor = (mime: string) => (mime.includes("mp4") || mime.includes("aac") ? "m4a" : "webm");

export type Rec = { addStream: (s: MediaStream) => void; stop: () => Promise<{ blob: Blob; mime: string; secs: number } | null> };

export async function startRecording(beatEl: HTMLAudioElement | null, streams: (MediaStream | null)[]): Promise<Rec> {
  if (typeof MediaRecorder === "undefined") throw new Error("Recording isn't supported on this browser.");
  const ac = context();
  if (ac.state !== "running") await ac.resume();
  const dest = ac.createMediaStreamDestination();
  const master = ac.createDynamicsCompressor(); // prevents clipping when voices + beat overlap
  master.threshold.value = -10; master.ratio.value = 6;
  master.connect(dest);
  let unshadow = () => {};
  if (beatEl && isIOS()) {
    // iPhone: never route the shared player through WebAudio (it would go silent on lock/background).
    // A hidden shadow copy follows the player and feeds only the recording mix.
    const sh = new Audio(); sh.crossOrigin = "anonymous"; sh.preload = "auto";
    const sync = () => {
      if (sh.src !== beatEl.currentSrc && beatEl.currentSrc) { sh.src = beatEl.currentSrc; }
      if (Math.abs(sh.currentTime - beatEl.currentTime) > 0.25) { try { sh.currentTime = beatEl.currentTime; } catch { /* not ready */ } }
      if (beatEl.paused) sh.pause(); else void sh.play().catch(() => {});
    };
    const evs = ["play", "pause", "seeked", "loadeddata", "playing"] as const;
    evs.forEach((e) => beatEl.addEventListener(e, sync));
    const drift = window.setInterval(sync, 2000);
    sync();
    const ss = ac.createMediaElementSource(sh);
    const g = ac.createGain(); g.gain.value = 0.7; ss.connect(g); g.connect(master);
    unshadow = () => { evs.forEach((e) => beatEl.removeEventListener(e, sync)); clearInterval(drift); sh.pause(); sh.removeAttribute("src"); };
  } else if (beatEl) {
    const src = beatChain(beatEl);
    const g = ac.createGain(); g.gain.value = 0.7; src.connect(g); g.connect(master);
  }
  const seen = new Set<string>();
  const addStream = (s: MediaStream) => {
    const t = s.getAudioTracks()[0]; if (!t || seen.has(t.id)) return; seen.add(t.id);
    const n = ac.createMediaStreamSource(new MediaStream([t])); const g = ac.createGain(); g.gain.value = 1; n.connect(g); g.connect(master);
  };
  streams.forEach((s) => s && addStream(s));
  const mime = recMime();
  const mr = new MediaRecorder(dest.stream, mime ? { mimeType: mime, audioBitsPerSecond: 128000 } : undefined);
  const chunks: Blob[] = [];
  mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const t0 = Date.now();
  mr.start(1000);
  return {
    addStream,
    stop: () => new Promise((res) => {
      unshadow();
      if (mr.state === "inactive") return res(null);
      mr.onstop = () => {
        const type = mr.mimeType || mime || "audio/webm";
        const blob = new Blob(chunks, { type });
        res(blob.size > 0 ? { blob, mime: type, secs: Math.max(1, Math.round((Date.now() - t0) / 1000)) } : null);
      };
      mr.stop();
    }),
  };
}

/** Uploads and verifies the file is really readable before anyone calls it saved. */
export async function uploadRecording(uid: string, id: string, blob: Blob, mime: string): Promise<string> {
  const path = `${uid}/${id}.${extFor(mime)}`;
  const { error } = await supabase.storage.from(REC_BUCKET).upload(path, blob, { contentType: mime.split(";")[0] ?? mime, upsert: true });
  if (error) throw error;
  const { data, error: e2 } = await supabase.storage.from(REC_BUCKET).createSignedUrl(path, 60);
  if (e2 || !data?.signedUrl) throw e2 ?? new Error("Upload not readable");
  return path;
}

export async function recordingUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from(REC_BUCKET).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
