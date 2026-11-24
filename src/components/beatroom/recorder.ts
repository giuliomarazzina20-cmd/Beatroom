import { supabase } from "@/integrations/supabase/client";

export const REC_BUCKET = "freestyle-audio";

/**
 * Real session recorder. Everything is mixed on the recording device with WebAudio and
 * captured by one MediaRecorder:
 *  - the beat is decoded once into an AudioBuffer and scheduled as a continuous source that
 *    follows the shared player (play/pause/seek/beat change) — it never depends on the
 *    player's network buffering, so stalls can't punch holes into the file;
 *  - every voice gets a high-pass, auto-gain (balances different mics) and a gentle compressor;
 *  - the beat sits at ~50% and ducks further while someone raps;
 *  - optional video: the participants are composited split-screen on a canvas.
 */
let ctx: AudioContext | null = null;
const elSources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

function context() {
  if (!ctx) {
    ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  }
  return ctx;
}

/** iPhone/iPad suspend WebAudio when the screen locks, so there the beat stays on the native player. */
export const isIOS = () => typeof navigator !== "undefined" && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

/** Speaker playback chain for the shared beat player (desktop/Android): make-up gain into a limiter. */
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
export function enhanceBeat(el: HTMLMediaElement | null) {
  if (!el || isIOS()) return;
  try { beatChain(el); const ac = context(); if (ac.state !== "running") void ac.resume(); } catch (e) { console.warn("[audio] enhance", e); }
}

/** Mix levels (initial control values; voices are auto-gained on top). */
export const MIX = { voice: 1, beat: 0.5, beatDucked: 0.28 } as const;

const AUDIO_TYPES = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4;codecs=aac", "audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac"];
const VIDEO_TYPES = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/webm;codecs=vp8,opus", "video/webm;codecs=vp9,opus", "video/webm", "video/mp4"];
/** Picks a container every player can open (never MP4+Opus, which Safari can't play). */
export function recMime(video = false): string {
  if (typeof MediaRecorder === "undefined") return "";
  return (video ? VIDEO_TYPES : AUDIO_TYPES).find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
}
export const isVideoMime = (m?: string | null) => !!m && m.startsWith("video/");
export const extFor = (mime: string) => mime.includes("mpeg") ? "mp3" : (mime.includes("mp4") || mime.includes("aac") ? (isVideoMime(mime) ? "mp4" : "m4a") : "webm");

export type Tile = { stream: MediaStream | null; name: string; mirror?: boolean };
export type RecResult = { blob: Blob; mime: string; secs: number };
export type Rec = { addStream: (s: MediaStream) => void; stop: () => Promise<RecResult | null> };

/* ---------- continuous beat feed ---------- */
const bufCache = new Map<string, Promise<AudioBuffer | null>>();
async function fetchDecode(url: string): Promise<AudioBuffer> {
  // no-store: Safari can hand back the media element's cached partial (Range) response, which can't be decoded
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(String(r.status));
  const ab = await r.arrayBuffer();
  if (ab.byteLength < 1024) throw new Error(`short body ${ab.byteLength}`);
  return await new Promise<AudioBuffer>((res, rej) => context().decodeAudioData(ab, res, rej));
}
function decode(url: string): Promise<AudioBuffer | null> {
  const key = url.split("?")[0] ?? url;
  let p = bufCache.get(key);
  if (!p) {
    p = fetchDecode(url)
      .catch((e) => { console.warn("[rec] beat decode failed, retrying", e); return fetchDecode(url); })
      .catch((e) => { console.warn("[rec] beat decode failed, using a synced copy", e); bufCache.delete(key); return null; });
    bufCache.set(key, p);
    if (bufCache.size > 3) bufCache.delete(bufCache.keys().next().value as string);
  }
  return p;
}

/**
 * Feeds the beat into the recording. State is reconciled (events + a light watchdog), so a beat that
 * starts, changes or resumes at any moment of the take always ends up in the file.
 */
function beatFeed(el: HTMLMediaElement, out: AudioNode): () => void {
  const ac = context();
  let node: AudioBufferSourceNode | null = null;
  let nodeAt = 0, nodeOff = 0; // ac time / beat offset when the node started
  let url = "";
  let buf: AudioBuffer | null = null;
  let failed = false;
  let copy: { el: HTMLAudioElement; src: MediaElementAudioSourceNode } | null = null;
  let alive = true;
  const halt = () => { if (node) { try { node.stop(); } catch { /* */ } node.disconnect(); node = null; } };
  const dropCopy = () => { if (copy) { copy.el.pause(); copy.src.disconnect(); copy.el.removeAttribute("src"); copy.el.load(); copy = null; } };
  // Decode failed: a hidden copy of the player (never the native one, which must keep lock-screen playback)
  const syncCopy = () => {
    if (!copy) {
      const c = document.createElement("audio"); c.crossOrigin = "anonymous"; c.preload = "auto";
      copy = { el: c, src: ac.createMediaElementSource(c) }; copy.src.connect(out);
    }
    const c = copy.el;
    if (c.src !== url) { c.src = url; }
    if (Math.abs(c.currentTime - el.currentTime) > 0.4) { try { c.currentTime = el.currentTime; } catch { /* */ } }
    c.loop = el.loop;
    if (el.paused) { if (!c.paused) c.pause(); } else if (c.paused) void c.play().catch(() => {});
  };
  const reconcile = (force = false) => {
    if (!alive) return;
    const src = el.currentSrc || el.src;
    if (!src) { halt(); dropCopy(); return; }
    if (src !== url) {
      url = src; buf = null; failed = false; halt(); dropCopy();
      const want = src;
      void decode(src).then((b) => { if (!alive || url !== want) return; buf = b; failed = !b; reconcile(); });
    }
    if (failed) { syncCopy(); return; }
    if (!buf) return; // still loading: the next reconcile picks it up
    if (el.paused) { halt(); return; }
    const pos = Math.min(Math.max(0, el.currentTime), buf.duration - 0.01);
    if (node) {
      const at = nodeOff + (ac.currentTime - nodeAt);
      const here = el.loop ? at % buf.duration : at;
      // a stalled player (still buffering) never jumps the take; only real seeks/jumps move the beat
      if (!force && (el.readyState < 3 || Math.abs(here - pos) < 1.5)) return;
    }
    halt();
    const n = ac.createBufferSource(); n.buffer = buf; n.loop = el.loop; n.connect(out);
    n.start(0, pos); node = n; nodeAt = ac.currentTime; nodeOff = pos;
    n.onended = () => { if (node === n) node = null; };
  };
  const evs = ["play", "pause", "loadeddata", "emptied", "ended"] as const;
  const on = () => reconcile();
  const onSeek = () => reconcile(true);
  evs.forEach((e) => el.addEventListener(e, on));
  el.addEventListener("seeked", onSeek);
  const iv = window.setInterval(() => reconcile(), 400);
  reconcile();
  return () => { alive = false; clearInterval(iv); evs.forEach((e) => el.removeEventListener(e, on)); el.removeEventListener("seeked", onSeek); halt(); dropCopy(); };
}

/* ---------- split-screen video compositor ---------- */
function compositor(tiles: () => Tile[]) {
  const W = 720, H = 1280;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d")!;
  const vids = new Map<string, HTMLVideoElement>();
  const vidFor = (s: MediaStream) => {
    const tr = s.getVideoTracks()[0]; if (!tr || tr.readyState !== "live" || !tr.enabled) return null;
    let v = vids.get(tr.id);
    if (!v) { v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = new MediaStream([tr]); void v.play().catch(() => {}); vids.set(tr.id, v); }
    return v;
  };
  const draw = () => {
    const ts = tiles().slice(0, 3);
    g.fillStyle = "#0a0a0a"; g.fillRect(0, 0, W, H);
    const h = H / Math.max(1, ts.length);
    ts.forEach((t, i) => {
      const y = i * h;
      const v = t.stream ? vidFor(t.stream) : null;
      if (v && v.videoWidth) {
        const sc = Math.max(W / v.videoWidth, h / v.videoHeight);
        const dw = v.videoWidth * sc, dh = v.videoHeight * sc;
        g.save(); g.beginPath(); g.rect(0, y, W, h); g.clip();
        if (t.mirror) { g.translate(W, 0); g.scale(-1, 1); }
        g.drawImage(v, (W - dw) / 2, y + (h - dh) / 2, dw, dh); g.restore();
      } else {
        g.fillStyle = "#171717"; g.fillRect(0, y, W, h);
        g.fillStyle = "#e11d2e"; g.beginPath(); g.arc(W / 2, y + h / 2 - 20, 70, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#fff"; g.font = "bold 64px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText((t.name.replace("@", "")[0] ?? "?").toUpperCase(), W / 2, y + h / 2 - 20);
      }
      g.fillStyle = "rgba(0,0,0,.55)"; g.fillRect(16, y + h - 64, Math.min(W - 32, 30 + t.name.length * 22), 44);
      g.fillStyle = "#fff"; g.font = "600 28px sans-serif"; g.textAlign = "left"; g.textBaseline = "middle";
      g.fillText(t.name.startsWith("@") ? t.name : `@${t.name}`, 30, y + h - 42);
      if (i > 0) { g.fillStyle = "#000"; g.fillRect(0, y - 2, W, 4); }
    });
  };
  draw();
  const iv = window.setInterval(draw, 1000 / 30);
  const stream = cv.captureStream(30);
  return { track: stream.getVideoTracks()[0]!, stop: () => { clearInterval(iv); stream.getTracks().forEach((t) => t.stop()); vids.forEach((v) => { v.pause(); v.srcObject = null; }); vids.clear(); } };
}

export async function startRecording(beatEl: HTMLAudioElement | null, streams: (MediaStream | null)[], opts?: { tiles?: () => Tile[] }): Promise<Rec> {
  if (typeof MediaRecorder === "undefined") throw new Error("Recording isn't supported on this browser.");
  const ac = context();
  if (ac.state !== "running") await ac.resume();
  // Keep the engine running for the whole take (a suspended context = silent gaps in the file)
  const wake = () => { if (ac.state !== "running" && ac.state !== "closed") void ac.resume(); };
  ac.addEventListener("statechange", wake);
  document.addEventListener("visibilitychange", wake);

  const dest = ac.createMediaStreamDestination();
  const limiter = ac.createDynamicsCompressor(); // final safety: no clipping
  limiter.threshold.value = -1; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.003; limiter.release.value = 0.1;
  limiter.connect(dest);

  const beatGain = ac.createGain(); beatGain.gain.value = MIX.beat; beatGain.connect(limiter);
  const unbeat = beatEl ? beatFeed(beatEl, beatGain) : () => {};

  // Voices: high-pass → auto-gain → light compression → limiter
  // Sources and their streams stay referenced for the whole take: an unreferenced stream can be
  // garbage-collected and its source node then goes silent (seen with remote call audio).
  type V = { an: AnalyserNode; agc: GainNode; buf: Float32Array<ArrayBuffer>; s: MediaStream; n: MediaStreamAudioSourceNode; peak: number };
  const voices: V[] = [];
  const seen = new Set<string>();
  const addStream = (s: MediaStream) => {
    const t = s.getAudioTracks()[0]; if (!t || t.readyState === "ended" || seen.has(t.id)) return; seen.add(t.id);
    // the original stream (the one already playing in the call) — a fresh wrapper can stay silent on some browsers
    const n = ac.createMediaStreamSource(s);
    const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 80;
    const agc = ac.createGain(); agc.gain.value = 1.5;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -22; comp.knee.value = 8; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.2;
    const vol = ac.createGain(); vol.gain.value = MIX.voice * 1.6; // make-up after compression
    const an = ac.createAnalyser(); an.fftSize = 1024;
    n.connect(hp); hp.connect(agc); agc.connect(comp); comp.connect(vol); vol.connect(limiter); hp.connect(an);
    voices.push({ an, agc, buf: new Float32Array(new ArrayBuffer(an.fftSize * 4)), s, n, peak: 0 });
  };
  const watched = new Map<MediaStream, () => void>();
  let cleaned = false;
  const watch = (s: MediaStream) => { if (cleaned || watched.has(s)) return; const on = () => addStream(s); watched.set(s, on); s.addEventListener("addtrack", on); };
  const add = (s: MediaStream) => { if (cleaned) return; watch(s); addStream(s); };
  streams.forEach((s) => s && add(s));

  // Auto-gain per voice + beat ducking while anyone raps
  const TARGET = 0.08;
  const loop = window.setInterval(() => {
    let speaking = false;
    for (const v of voices) {
      v.an.getFloatTimeDomainData(v.buf);
      let sum = 0; for (let i = 0; i < v.buf.length; i++) sum += v.buf[i]! * v.buf[i]!;
      const rms = Math.sqrt(sum / v.buf.length);
      v.peak = Math.max(v.peak, rms);
      if (rms > 0.015) {
        speaking = true;
        const want = Math.min(4, Math.max(0.6, TARGET / rms));
        v.agc.gain.setTargetAtTime(want, ac.currentTime, 0.8);
      }
    }
    beatGain.gain.setTargetAtTime(speaking ? MIX.beatDucked : MIX.beat, ac.currentTime, speaking ? 0.08 : 0.6);
  }, 60);
  // Diagnostics: which inputs actually carried sound (helps tell a silent friend from a dead input)
  const diag = window.setInterval(() => {
    console.info("[rec] levels", { beat: beatGain.gain.value.toFixed(2), voices: voices.map((v) => v.peak.toFixed(3)), ctx: ac.state, rate: ac.sampleRate });
    voices.forEach((v) => { v.peak = 0; });
  }, 5000);

  const comp = opts?.tiles ? compositor(opts.tiles) : null;
  const mime = recMime(!!comp);
  const out = new MediaStream([...dest.stream.getAudioTracks(), ...(comp ? [comp.track] : [])]);
  const mr = new MediaRecorder(out, mime ? { mimeType: mime, audioBitsPerSecond: 160000, ...(comp ? { videoBitsPerSecond: 2_500_000 } : {}) } : undefined);
  const chunks: Blob[] = [];
  mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const t0 = Date.now();
  let stopWork: Promise<RecResult | null> | null = null;
  const cleanup = () => {
    if (cleaned) return; cleaned = true;
    clearInterval(loop); clearInterval(diag);
    watched.forEach((on, stream) => stream.removeEventListener("addtrack", on)); watched.clear();
    voices.forEach((v) => { v.n.disconnect(); v.an.disconnect(); v.agc.disconnect(); });
    unbeat(); comp?.stop(); dest.stream.getTracks().forEach((t) => t.stop());
    ac.removeEventListener("statechange", wake); document.removeEventListener("visibilitychange", wake);
    beatGain.disconnect(); limiter.disconnect();
  };
  let resolveStop: (result: RecResult | null) => void = () => {};
  let settled = false;
  let result: RecResult | null = null;
  const complete = () => {
    if (settled) return; settled = true; cleanup();
    const type = mr.mimeType || mime || (comp ? "video/webm" : "audio/webm");
    const blob = new Blob(chunks, { type });
    result = blob.size > 2048 ? { blob, mime: type, secs: Math.max(1, Math.round((Date.now() - t0) / 1000)) } : null;
    resolveStop(result);
  };
  mr.onstop = complete;
  // Browsers issue final dataavailable/onstop after a recording error; retain those chunks.
  mr.onerror = () => { if (mr.state !== "inactive") { try { mr.stop(); } catch { complete(); } } };
  try { mr.start(1000); } catch (e) { cleanup(); throw e; }
  return {
    addStream: add,
    stop: () => {
      if (stopWork) return stopWork;
      stopWork = new Promise((resolve) => { resolveStop = resolve; });
      if (settled) resolveStop(result);
      else if (mr.state !== "inactive") { try { mr.stop(); } catch { complete(); } }
      // onstop, already installed, handles both explicit stop and unexpected device termination.
      return stopWork;
    },
  };
}

/** Decides whether the stored file is complete. content-range is often hidden by CORS, so only a real mismatch fails. */
export function storedSizeOk(contentRange: string | null, contentLength: string | null, blobSize: number): boolean {
  const total = Number(contentRange?.split("/")[1] ?? (contentRange ? contentLength : null) ?? 0);
  return !total || total === blobSize;
}

/** Uploads, then reads the stored file back and checks its size before anyone calls it saved. */
export async function uploadRecording(uid: string, id: string, blob: Blob, mime: string): Promise<string> {
  if (blob.size < 2048) throw new Error("empty-recording");
  const path = `${uid}/${id}.${extFor(mime)}`;
  const { error } = await supabase.storage.from(REC_BUCKET).upload(path, blob, { contentType: mime.split(";")[0] ?? mime, upsert: true });
  if (error) { console.error("[rec] upload failed", { status: error.statusCode, message: error.message }); throw new Error(`upload:${error.statusCode ?? "?"}:${error.message}`); }
  const { data, error: e2 } = await supabase.storage.from(REC_BUCKET).createSignedUrl(path, 60);
  if (e2 || !data?.signedUrl) { console.error("[rec] sign failed", e2); throw new Error(`sign:${e2?.message ?? "no url"}`); }
  let head: Response;
  try {
    head = await fetch(data.signedUrl, { headers: { Range: "bytes=0-0" } });
  } catch (e) { console.error("[rec] verify network", e); throw new Error("network:stored file not reachable"); }
  if (!head.ok) { console.error("[rec] verify status", head.status); throw new Error(`verify:${head.status}`); }
  if (!storedSizeOk(head.headers.get("content-range"), head.headers.get("content-length"), blob.size)) {
    console.error("[rec] verify size mismatch", { range: head.headers.get("content-range"), len: head.headers.get("content-length"), blob: blob.size });
    throw new Error("incomplete:stored file size mismatch");
  }
  return path;
}

/** Turns an upload failure into a message that matches its real cause. */
export function uploadErrorMessage(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (m.startsWith("empty-recording")) return "The recording is empty. Try recording again.";
  if (m.includes("413") || m.toLowerCase().includes("too large") || m.toLowerCase().includes("exceeded")) return "The recording is too large to save.";
  if (/^(upload|sign|verify):(401|403)|not signed in/i.test(m)) return "Your session expired. Sign in again and retry — the recording is still here.";
  if (m.startsWith("network:") || m.includes("Failed to fetch") || m.includes("NetworkError")) return "No connection while saving. The recording is still here — try again.";
  if (m.startsWith("incomplete:")) return "The upload was interrupted. The recording is still here — try again.";
  return "Couldn't save the recording. It's still here — try again.";
}

export async function recordingUrl(path: string): Promise<string | null> {
  const { signPlayback } = await import("@/lib/audio-playback.functions");
  try { return (await signPlayback({ data: { bucket: REC_BUCKET, path } })).url; } catch { return null; }
}
