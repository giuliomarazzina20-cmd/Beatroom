import { registerMicOwner } from "./mic-registry";
import { recMime } from "./recorder";
import { audioUrl } from "./audio";
import type { Beat } from "./data";
import { createMixLimiter } from "./solo-export";
import { mirrorsPreview } from "./solo-video";

export type SoloSettings = { beatId: string | null; countIn: boolean; words: boolean; headphones: boolean; mode: "audio" | "video"; calibrationMs: number | null };
export const SOLO_DEFAULTS: SoloSettings = { beatId: null, countIn: true, words: true, headphones: false, mode: "audio", calibrationMs: null };
export const validTempo = (bpm: number) => Number.isFinite(bpm) && bpm > 0;
export function recordingDuration(bars: number, bpm: number) { return validTempo(bpm) ? bars * 4 * 60 / bpm : null; }
export function durationLabel(seconds: number | null) {
  if (seconds === null) return "—";
  const n = Math.round(seconds);
  return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
}
export function signalLevel(samples: Float32Array) {
  let sum = 0, peak = 0;
  for (const sample of samples) { sum += sample * sample; peak = Math.max(peak, Math.abs(sample)); }
  const rms = samples.length ? Math.sqrt(sum / samples.length) : 0;
  return { db: Math.max(-60, Math.min(0, rms > 0 ? 20 * Math.log10(rms) : -60)), clipping: peak >= .98 };
}
const peakCache = new WeakMap<AudioBuffer, Map<string, number[]>>();
export function computeBeatPeaks(buffer: AudioBuffer, bpm: number, totalBeats: number): number[] {
  if (!validTempo(bpm) || !Number.isFinite(totalBeats) || totalBeats < 1) return [];
  const key = `${bpm}:${totalBeats}`;
  const cached = peakCache.get(buffer)?.get(key); if (cached) return cached;
  const interval = 60 / bpm * buffer.sampleRate;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const result = Array.from({ length: Math.floor(totalBeats) }, (_, beat) => {
    const from = Math.floor(beat * interval), to = Math.floor((beat + 1) * interval);
    // The partial final interval ends at the real file boundary; never wrap peaks.
    let peak = 0;
    for (const data of channels) for (let i = from; i < Math.min(to, buffer.length); i++) { const v = Math.abs(data[i] ?? 0); if (v > peak) peak = v; }
    return peak;
  });
  const cache = peakCache.get(buffer) ?? new Map<string, number[]>(); cache.set(key, result); peakCache.set(buffer, cache);
  return result;
}
/** Approximate human tap preference, deliberately separate from device latency. */
export function timingAdjustment(taps: number[], clicks: number[]) {
  const diffs = taps.slice(0, clicks.length).map((tap, i) => tap - (clicks[i] ?? tap)).filter((d) => Math.abs(d) <= .5);
  if (diffs.length < 4) throw new Error("Tap along with at least four clicks, then try again.");
  return Math.round(diffs.reduce((a, b) => a + b, 0) / diffs.length * 1000);
}
export function micConstraints(headphones: boolean, supported: MediaTrackSupportedConstraints) {
  const audio: MediaTrackConstraints = {};
  // Speaker takes ask the device to cancel the beat it plays, so the voice stays separate and
  // the original digital beat is added once in Review. Headphone takes stay unprocessed.
  // These remain best-effort requests: the device decides what it really applies.
  if (supported.echoCancellation) audio.echoCancellation = !headphones;
  if (supported.noiseSuppression) audio.noiseSuppression = false;
  if (supported.autoGainControl) audio.autoGainControl = false;
  return audio;
}
export function readSoloSettings(uid: string): SoloSettings {
  try {
    const v = JSON.parse(localStorage.getItem(`br_solo:${uid}`) ?? "null");
    if (!v) return { ...SOLO_DEFAULTS };
    return { ...SOLO_DEFAULTS, beatId: typeof v.beatId === "string" ? v.beatId : null, mode: v.mode === "video" ? "video" : "audio", countIn: v.countIn !== false, words: v.words !== false, headphones: v.headphones === true, calibrationMs: Number.isFinite(v.calibrationMs) ? v.calibrationMs : null };
  } catch { return { ...SOLO_DEFAULTS }; }
}
function bounded<T>(promise: Promise<T>, message: string, ms = 15000): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([promise, new Promise<T>((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); })]).finally(() => clearTimeout(timer));
}
const VOICE_TYPES = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
/** Real supported container only; "" lets the browser choose and the recorder reports the actual type. */
export function pickVoiceMime(supported: (m: string) => boolean = (m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) {
  return VOICE_TYPES.find((m) => supported(m)) ?? "";
}
export type SoloCaptureResult = { blob: Blob; mime: string; fileDuration: number; captureStartedAt: number | null; stoppedAt: number; video?: { blob: Blob; mime: string; mirrored?: boolean } | null };
export type SoloLifecycle = "idle" | "running" | "suspended" | "closed";
export type SoloTimeline = { startAt: number; bpm: number; bars: number; duration: number; endAt: number; countInAt: number | null; calibrationMs: number | null; captureStartedAt: number | null; peaks: number[] };
/** Scoped to solo Record only: never taps or reuses the live-call context. */
export class SoloAudioEngine {
  context: AudioContext | null = null;
  mic: MediaStream | null = null;
  camera: MediaStream | null = null;
  micGain: GainNode | null = null;
  monitorGain: GainNode | null = null;
  micAnalyser: AnalyserNode | null = null;
  beatGain: GainNode | null = null;
  beatMonitorGain: GainNode | null = null;
  beatAnalyser: AnalyserNode | null = null;
  /** Voice-only capture bus: fed solely by micGain (record gain), never beat or clicks. */
  voiceBus: MediaStreamAudioDestinationNode | null = null;
  buffer: AudioBuffer | null = null;
  bufferId: string | null = null;
  onState: (state: SoloLifecycle) => void = () => {};
  onDisconnect: () => void = () => {};
  /** Actual browser interruptions finalize the recoverable part; never resume a drifting capture. */
  onInterruption: (message: string) => void = () => {};
  private micSource: MediaStreamAudioSourceNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private clicks: OscillatorNode[] = [];
  private generation = 0;
  private beatJob = 0;
  private reviewJob = 0;
  private bufferPath: string | null = null;
  private micJob: Promise<void> | null = null;
  private micHeadphones: boolean | null = null;
  /** What the open microphone reports about echo cancellation; null = no mic or not reported. */
  echoCancelled: boolean | null = null;
  /** Headphone-mode vocal polish between mic gain and capture: rumble filter + gentle leveling. */
  private vocalChain: AudioNode[] = [];
  session: SoloTimeline | null = null;
  private capture: { recorder: MediaRecorder; mime: string; startedAt: number | null; stoppedAt: number | null; interrupted: boolean; done: Promise<Blob>; video: boolean; mirrored: boolean } | null = null;

  /** Must be called synchronously in a click handler before fetching/permissions. */
  async resume() {
    if (!this.context || this.context.state === "closed") {
      const Ctor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) throw new Error("This browser doesn't support recording audio. Try Safari or Chrome.");
      this.context = new Ctor({ latencyHint: "interactive" });
      const c = this.context;
      this.voiceBus = c.createMediaStreamDestination();
      this.beatGain = c.createGain(); this.beatGain.gain.value = .7;
      this.beatAnalyser = this.analyser(c);
      this.beatMonitorGain = c.createGain(); this.beatMonitorGain.gain.value = 1;
      this.beatGain.connect(this.beatAnalyser); this.beatAnalyser.connect(this.beatMonitorGain); this.beatMonitorGain.connect(c.destination);
      c.onstatechange = () => {
        this.onState(c.state === "running" ? "running" : c.state === "closed" ? "closed" : "suspended");
        if (c.state !== "running") this.interruptCapture("Audio was interrupted. The recoverable part was finalized; record another take to continue.");
      };
    }
    const context = this.context;
    await bounded(context.resume(), "Audio is paused. Tap Try again to resume.", 5000);
    if (this.context !== context || context.state !== "running") throw new Error("Audio is paused. Tap Try again to resume.");
    this.onState("running");
  }
  private analyser(c: AudioContext) { const a = c.createAnalyser(); a.fftSize = 1024; a.smoothingTimeConstant = 0; return a; }
  async enableMic(headphones: boolean): Promise<void> {
    if (this.micJob) { await this.micJob; if (this.micHeadphones !== headphones) return this.enableMic(headphones); return; }
    const c = this.context; if (!c) throw new Error("Tap Try again to enable audio.");
    if (this.mic?.active && this.micHeadphones === headphones) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone recording is unavailable in this browser.");
    this.clearMic();
    const gen = this.generation;
    let expired = false;
    const request = navigator.mediaDevices.getUserMedia({ audio: micConstraints(headphones, navigator.mediaDevices.getSupportedConstraints()), video: false }).then((stream) => {
      if (expired || gen !== this.generation || c.state === "closed") { stream.getTracks().forEach((t) => t.stop()); throw new Error("Microphone request cancelled."); }
      return stream;
    });
    this.micJob = (async () => {
      try {
        const stream = await bounded(request, "Microphone permission is still waiting. Allow access, then tap Try again.");
        this.mic = stream; registerMicOwner(stream); this.micHeadphones = headphones;
        const applied = stream.getAudioTracks()[0]?.getSettings?.().echoCancellation;
        this.echoCancelled = typeof applied === "boolean" ? applied : null;
        this.micSource = c.createMediaStreamSource(stream); this.micGain = c.createGain();
        this.micAnalyser = this.analyser(c); this.monitorGain = c.createGain(); this.monitorGain.gain.value = 0;
        this.micSource.connect(this.micGain);
        // A mild rumble filter only. Never normalize/compress capture to invent vocal quality.
        let tap: AudioNode = this.micGain;
        if (headphones) {
          const highpass = c.createBiquadFilter(); highpass.type = "highpass"; highpass.frequency.value = 80; highpass.Q.value = .7;
          this.micGain.connect(highpass); tap = highpass;
          this.vocalChain = [highpass];
        }
        tap.connect(this.micAnalyser);
        tap.connect(this.monitorGain); this.monitorGain.connect(c.destination);
        if (this.voiceBus) tap.connect(this.voiceBus);
        stream.getTracks().forEach((t) => {
          t.onmute = () => this.interruptCapture("Microphone input was interrupted. Check your microphone before recording another take.");
          t.onended = () => { this.interruptCapture("Your microphone disconnected. The recoverable part was finalized."); this.clearMic(); this.onDisconnect(); };
        });
      } catch (e) { expired = true; throw e; }
      finally { this.micJob = null; }
    })();
    return this.micJob;
  }
  /** Camera asked for; the preview reads the active one from the track and falls back to this. */
  readonly cameraFacing = "user" as const;
  async enableCamera(enabled: boolean) {
    if (!enabled) { this.releaseCamera(); return; }
    if (this.camera?.active) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera recording is unavailable.");
    const gen = this.generation; let expired = false;
    // Only facingMode and an ideal landscape size: portrait/min/max/aspect hints make browsers crop the sensor frame (a zoomed picture).
    const video: MediaTrackConstraints & { resizeMode?: string } = { facingMode: this.cameraFacing, width: { ideal: 1280 }, height: { ideal: 720 } };
    if ((navigator.mediaDevices.getSupportedConstraints() as { resizeMode?: boolean }).resizeMode) video.resizeMode = "none";
    const request = navigator.mediaDevices.getUserMedia({ audio: false, video }).then(async (stream) => {
      const track = stream.getVideoTracks()[0];
      try {
        const zoom = (track?.getCapabilities?.() as { zoom?: { min?: number } } | undefined)?.zoom;
        if (track && typeof zoom?.min === "number") await track.applyConstraints({ advanced: [{ zoom: zoom.min } as MediaTrackConstraintSet] });
      } catch { /* zoom is optional */ }
      if (expired || gen !== this.generation) { stream.getTracks().forEach((t) => t.stop()); throw new Error("Camera request cancelled."); }
      return stream;
    });
    try {
      this.camera = await bounded(request, "Allow camera access, then try again.");
      this.camera.getVideoTracks().forEach((t) => {
        t.onmute = () => this.interruptCapture("Camera input was interrupted. The recoverable part was finalized.");
        t.onended = () => this.interruptCapture("Your camera disconnected. Check it before recording another take.");
      });
    }
    catch (e) { expired = true; throw e; }
  }
  releaseCamera() { this.camera?.getTracks().forEach((t) => { t.onended = null; t.onmute = null; t.stop(); }); this.camera = null; }
  async loadBeat(beat: Beat) {
    const c = this.context; if (!c) throw new Error("Audio is not ready.");
    if (!beat.audioPath) throw new Error("This beat has no playable audio. Choose another beat.");
    const job = ++this.beatJob;
    if (this.bufferId === beat.id && this.bufferPath === beat.audioPath && this.buffer) return this.buffer;
    const gen = this.generation;
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const url = await bounded(audioUrl(beat.audioPath), "Couldn't load the beat. Try again.");
      if (!url) throw new Error("Couldn't load the beat. Choose another beat or try again.");
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error("Couldn't download the beat. Try again.");
      const buffer = await bounded(c.decodeAudioData(await response.arrayBuffer()), "Beat decoding timed out. Choose another beat.", 20000);
      if (gen !== this.generation || job !== this.beatJob) throw new Error("Beat request cancelled.");
      if (!Number.isFinite(buffer.duration) || buffer.duration <= 0) throw new Error("The full beat audio is invalid. Choose another beat.");
      this.buffer = buffer; this.bufferId = beat.id; this.bufferPath = beat.audioPath; return buffer;
    } catch (e) {
      if (e instanceof DOMException && e.name === "EncodingError") throw new Error("This beat couldn't be decoded. Choose another beat.");
      if (e instanceof DOMException && e.name === "AbortError") throw new Error("Beat loading timed out. Try again.");
      throw e;
    } finally { clearTimeout(timer); }
  }
  get latency() { const c = this.context; return { inputEstimate: null, baseOutputEstimate: c?.baseLatency ?? null, outputEstimate: c?.outputLatency ?? null }; }
  get now() { return this.context?.currentTime ?? 0; }
  meter() {
    if (!this.micAnalyser) return { db: -60, clipping: false };
    const samples = new Float32Array(this.micAnalyser.fftSize); this.micAnalyser.getFloatTimeDomainData(samples); return signalLevel(samples);
  }
  /** Instantaneous sample peak of the recorded input (post mic gain), for the live waveform. */
  micPeak() {
    if (!this.micAnalyser) return null;
    const samples = new Float32Array(this.micAnalyser.fftSize); this.micAnalyser.getFloatTimeDomainData(samples);
    let peak = 0; for (const v of samples) { const a = Math.abs(v); if (a > peak) peak = a; } return peak;
  }
  prepare(bpm: number, settings: SoloSettings) {
    const duration = this.buffer?.duration ?? null;
    const bars = duration !== null && validTempo(bpm) ? Math.ceil(duration * bpm / 240) : 0;
    if (!validTempo(bpm) || !this.context || !this.buffer || duration === null || !Number.isFinite(duration) || duration <= 0) throw new Error("Choose a beat with a valid BPM.");
    if (this.context.state !== "running") throw new Error("Audio is paused. Tap Try again to resume.");
    // Prepare peaks before choosing the scheduling origin. Bars are display metadata only.
    const peaks = computeBeatPeaks(this.buffer, bpm, bars * 4);
    const origin = this.now + .15;
    const startAt = origin + (settings.countIn ? 4 * 60 / bpm : 0);
    this.session = { startAt, bpm, bars, duration, endAt: startAt + duration, countInAt: settings.countIn ? origin : null, calibrationMs: settings.calibrationMs, captureStartedAt: null, peaks };
    return this.session;
  }
  /** Step 2A schedules listening only. Media capture is deliberately deferred. */
  beginTake(bpm: number, settings: SoloSettings, capture = false) {
    this.stopTake();
    try {
      // Recorder starts before the scheduling origin so the voice attack is never lost (preroll).
      if (capture) this.startCapture(settings.mode === "video");
      const session = this.prepare(bpm, settings);
      if (session.countInAt !== null) this.metronome(session.bpm, 4, session.countInAt);
      this.playAt(session.startAt, session.duration);
      return session;
    } catch (error) {
      this.stopTake();
      throw error;
    }
  }
  stopTake() { this.stopReview(); this.stopPlayback(); this.stopClicks(); this.cancelCapture(); this.session = null; }
  get capturing() { return !!this.capture; }
  private startCapture(video = false) {
    if (typeof MediaRecorder === "undefined") throw new Error("Recording isn't supported in this browser. Try Safari or Chrome.");
    if (!this.voiceBus || !this.mic?.active || !this.micGain) throw new Error("Your microphone isn't connected. Go back and test your microphone.");
    if (video && !this.camera?.active) throw new Error("Your camera is not connected. Go back and try again.");
    const mime = video ? recMime(true) : pickVoiceMime();
    const stream = video ? new MediaStream([...this.voiceBus.stream.getAudioTracks(), ...(this.camera?.getVideoTracks() ?? [])]) : this.voiceBus.stream;
    let recorder: MediaRecorder;
    try { recorder = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 128000, ...(video ? { videoBitsPerSecond: 2_000_000 } : {}) }); }
    catch { throw new Error("Recording couldn't start on this device. Try again."); }
    const chunks: Blob[] = [];
    const mirrored = video && mirrorsPreview(this.camera?.getVideoTracks()[0]?.getSettings().facingMode, this.cameraFacing);
    const cap = { recorder, video, mirrored, mime: recorder.mimeType || mime, startedAt: null as number | null, stoppedAt: null as number | null, interrupted: false, done: null as unknown as Promise<Blob> };
    cap.done = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: cap.mime || chunks[0]?.type || "" }));
        if (this.capture === cap) this.interruptCapture("Recording stopped unexpectedly. The recoverable part was finalized.");
      };
      recorder.onerror = () => {
        // MediaRecorder emits final data and stop after an error. Let decoding decide
        // whether those real chunks are usable rather than discarding them immediately.
        if (this.capture === cap) this.interruptCapture("Recording was interrupted. Check the recovered take before saving.");
        else if (!chunks.length && recorder.state !== "inactive") reject(new Error("Recording failed. Try again."));
      };
    });
    cap.done.catch(() => {});
    // Event time is an estimate of the first sample, never treated as exact.
    recorder.onstart = () => { if (this.capture === cap) cap.startedAt = this.now; };
    try { recorder.start(1000); } catch { throw new Error("Recording couldn't start on this device. Try again."); }
    this.capture = cap;
  }
  private cancelCapture() {
    const cap = this.capture; this.capture = null;
    if (cap && cap.recorder.state !== "inactive") { try { cap.recorder.stop(); } catch { /* already stopped */ } }
  }
  interruptCapture(message: string) {
    const cap = this.capture;
    if (!cap || cap.interrupted) return;
    cap.interrupted = true; cap.stoppedAt = this.now;
    this.stopPlayback(); this.stopClicks();
    // Stop immediately even if the UI is backgrounded and React has not run yet.
    if (cap.recorder.state !== "inactive") { try { cap.recorder.stop(); } catch { /* stop already underway */ } }
    this.onInterruption(message);
  }
  /** Single finalization path: stops beat/clicks, waits for the last chunk, verifies decodable non-empty audio. */
  async finishCapture(): Promise<SoloCaptureResult> {
    const cap = this.capture; this.capture = null;
    const stoppedAt = cap?.stoppedAt ?? this.now;
    this.stopPlayback(); this.stopClicks(); this.session = null;
    if (!cap) throw new Error("No audio was captured for this take.");
    if (cap.recorder.state !== "inactive") cap.recorder.stop();
    const blob = await bounded(cap.done, "Finishing the take took too long. Try again.", 10000);
    const result = { blob, mime: blob.type || cap.mime, fileDuration: 0, captureStartedAt: cap.startedAt, stoppedAt, video: cap.video ? { blob, mime: blob.type || cap.mime, mirrored: cap.mirrored } : null };
    if (!blob.size) throw Object.assign(new Error("No audio was captured. Check your microphone and try again."), { result });
    const c = this.context; if (!c) throw Object.assign(new Error("Audio closed before the take was ready."), { result });
    try {
      const decoded = await bounded(c.decodeAudioData(await blob.arrayBuffer()), "The take couldn't be checked. Try again.", 10000);
      if (!decoded.duration) throw new Error("empty");
      result.fileDuration = decoded.duration;
    } catch { throw Object.assign(new Error("The recorded audio couldn't be decoded. Try again."), { result }); }
    return result;
  }
  private review: { takeId: string; voice: AudioBuffer; beat: AudioBuffer } | null = null;
  private reviewNodes: { sources: AudioBufferSourceNode[]; voice: { source: AudioBufferSourceNode; envelope: GainNode } | null; gain: GainNode; beatGain: GainNode; limiter: DynamicsCompressorNode; end: number } | null = null;
  /** Decodes the take's voice once per take; the beat buffer is reused from recording. */
  async prepareReview(takeId: string, blob: Blob, beat: Beat) {
    if (!this.context || this.context.state === "closed") await this.resume();
    const c = this.context; if (!c) throw new Error("Audio is not ready."); const gen = this.generation;
    const job = ++this.reviewJob;
    const beatBuffer = await this.loadBeat(beat);
    if (this.review?.takeId !== takeId) {
      const voice = await bounded(c.decodeAudioData(await blob.arrayBuffer()), "The take couldn't be loaded. Try again.", 15000);
      if (gen !== this.generation || job !== this.reviewJob) throw new Error("Review request cancelled.");
      this.review = { takeId, voice, beat: beatBuffer };
    }
    return { voiceDuration: this.review.voice.duration, beatDuration: this.review.beat.duration };
  }
  /** One clock for both sources: schedules voice and beat on the same AudioContext start time. Returns timeline origin. */
  playReview(takeId: string, plan: { from: number; remaining: number; voiceDelay: number; voiceOffset: number; beatOffset: number }, gains: { voice: number; beat: number } = { voice: .9, beat: .7 }) {
    const c = this.context; const r = this.review;
    if (!c || !r || r.takeId !== takeId || !this.buffer) throw new Error("The take isn't ready yet.");
    this.stopReview(); this.stopPlayback(); this.stopClicks();
    const when = c.currentTime + .06, end = when + plan.remaining;
    // Same fixed gain stages as the export render (solo-export.ts): no other processing.
    const limiter = createMixLimiter(c); limiter.connect(c.destination);
    const gain = c.createGain(); gain.gain.value = gains.voice; gain.connect(limiter);
    const beatGain = c.createGain(); beatGain.gain.value = gains.beat; beatGain.connect(limiter);
    const sources: AudioBufferSourceNode[] = [];
    // Exactly one copy of the original beat; its gain alone decides whether it is heard.
    const beat = c.createBufferSource(); beat.buffer = r.beat; beat.loop = true; beat.connect(beatGain);
    beat.start(when, plan.beatOffset); beat.stop(end); sources.push(beat);
    this.reviewNodes = { sources, voice: null, gain, beatGain, limiter, end };
    this.scheduleReviewVoice(when, plan);
    return when - plan.from;
  }
  private scheduleReviewVoice(when: number, plan: { remaining: number; voiceDelay: number; voiceOffset: number }, fade = false) {
    const c = this.context, r = this.review, n = this.reviewNodes;
    if (!c || !r || !n) return;
    const voiceAt = when + plan.voiceDelay;
    const end = Math.min(n.end, when + plan.remaining);
    if (voiceAt < end && plan.voiceOffset >= 0 && plan.voiceOffset < r.voice.duration) {
      const envelope = c.createGain(); envelope.gain.setValueAtTime(fade ? 0 : 1, voiceAt);
      if (fade) envelope.gain.linearRampToValueAtTime(1, voiceAt + .005);
      envelope.connect(n.gain);
      const voice = c.createBufferSource(); voice.buffer = r.voice; voice.connect(envelope);
      voice.start(voiceAt, plan.voiceOffset, Math.min(end - voiceAt, r.voice.duration - plan.voiceOffset));
      n.sources.push(voice); n.voice = { source: voice, envelope };
      voice.onended = () => { voice.disconnect(); envelope.disconnect(); const i = n.sources.indexOf(voice); if (i >= 0) n.sources.splice(i, 1); if (n.voice?.source === voice) n.voice = null; };
    }
  }
  /** Replace only the voice at the current musical position; beat and common origin stay untouched. */
  updateReviewTiming(takeId: string, plan: { remaining: number; voiceDelay: number; voiceOffset: number }) {
    const c = this.context, n = this.reviewNodes;
    if (!c || !n || this.review?.takeId !== takeId) return;
    const old = n.voice; n.voice = null;
    if (old) {
      old.envelope.gain.cancelScheduledValues(c.currentTime);
      old.envelope.gain.setValueAtTime(1, c.currentTime);
      old.envelope.gain.linearRampToValueAtTime(0, c.currentTime + .005);
      try { old.source.stop(c.currentTime + .005); } catch { /* already finished */ }
    }
    this.scheduleReviewVoice(c.currentTime, plan, true);
  }
  /** Live volume change during Review playback. */
  setReviewGains(gains: { voice: number; beat: number }) {
    const n = this.reviewNodes; const c = this.context; if (!n || !c) return;
    n.gain.gain.setTargetAtTime(gains.voice, c.currentTime, .01); n.beatGain.gain.setTargetAtTime(gains.beat, c.currentTime, .01);
  }
  /** Decoded sources of the current take for offline export (never modified). */
  reviewSources(takeId: string) { return this.review?.takeId === takeId ? { voice: this.review.voice, beat: this.review.beat } : null; }
  decode(data: ArrayBuffer) { if (!this.context) throw new Error("Audio is not ready."); return this.context.decodeAudioData(data); }
  stopReview() {
    const n = this.reviewNodes; this.reviewNodes = null; if (!n) return;
    n.sources.forEach((s) => { try { s.stop(); } catch { /* not started */ } s.disconnect(); }); n.voice?.envelope.disconnect(); n.gain.disconnect(); n.beatGain.disconnect(); n.limiter.disconnect();
  }
  discardReview() { this.reviewJob++; this.stopReview(); this.review = null; }
  /** Releases only the microphone; AudioContext and decoded beat stay for future Review playback. */
  releaseMic() { this.clearMic(); this.releaseCamera(); }
  setMix(mix: { beat: number; voice: number; mic: number }, headphones: boolean) {
    const c = this.context; if (!c) return;
    const set = (node: GainNode | null, value: number, max: number) => node?.gain.setTargetAtTime(Math.max(0, Math.min(max, value)), c.currentTime, .02);
    set(this.beatMonitorGain, mix.beat, 1);
    set(this.monitorGain, headphones ? mix.voice : 0, 1);
    set(this.micGain, mix.mic, 2);
  }
  playAt(startAt: number, duration: number, offset = 0) {
    const c = this.context; if (!c || !this.buffer || !this.beatGain) throw new Error("Beat audio isn't ready.");
    this.stopPlayback(); const source = c.createBufferSource(); source.buffer = this.buffer; source.loop = false; source.connect(this.beatGain);
    source.start(Math.max(c.currentTime, startAt), offset); source.stop(Math.max(c.currentTime, startAt) + duration); this.source = source;
    source.onended = () => { source.disconnect(); if (this.source === source) this.source = null; };
  }
  metronome(bpm: number, count = 8, startAt = this.now + .5) {
    const c = this.context; if (!c || !validTempo(bpm)) throw new Error("Audio is not ready.");
    this.stopClicks();
    const times = Array.from({ length: count }, (_, i) => startAt + i * 60 / bpm);
    times.forEach((at, i) => {
      const oscillator = c.createOscillator(), gain = c.createGain(); oscillator.frequency.value = i % 4 === 0 ? 1200 : 850;
      gain.gain.setValueAtTime(.12, at); gain.gain.exponentialRampToValueAtTime(.001, at + .06);
      oscillator.connect(gain); gain.connect(c.destination); oscillator.start(at); oscillator.stop(at + .07);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); }; this.clicks.push(oscillator);
    });
    return times;
  }
  stopClicks() { this.clicks.forEach((o) => { try { o.stop(); } catch { /* already ended */ } }); this.clicks = []; }
  stopPlayback() { try { this.source?.stop(); } catch { /* already stopped */ } this.source?.disconnect(); this.source = null; }
  private clearMic() {
    this.mic?.getTracks().forEach((t) => { t.onended = null; t.onmute = null; t.stop(); }); this.mic = null; this.micHeadphones = null; this.echoCancelled = null;
    this.micSource?.disconnect(); this.micGain?.disconnect(); this.micAnalyser?.disconnect(); this.monitorGain?.disconnect();
    this.vocalChain.forEach((n) => n.disconnect()); this.vocalChain = [];
    this.micSource = null; this.micGain = null; this.micAnalyser = null; this.monitorGain = null;
  }
  dispose() {
    this.generation++; this.beatJob++; this.discardReview(); this.cancelCapture(); this.stopPlayback(); this.stopClicks(); this.clearMic(); this.releaseCamera(); this.session = null;
    this.beatGain?.disconnect(); this.beatAnalyser?.disconnect(); this.beatMonitorGain?.disconnect(); this.voiceBus?.disconnect(); this.voiceBus = null;
    const c = this.context; this.context = null; this.buffer = null; this.bufferId = null; this.bufferPath = null;
    if (c) { c.onstatechange = null; void c.close().catch(() => {}); }
    this.onState("idle");
  }
}