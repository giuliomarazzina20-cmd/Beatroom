import { audioUrl } from "./audio";
import type { Beat } from "./data";

export type SoloSettings = { beatId: string | null; bars: 8 | 16 | 32; countIn: boolean; words: boolean; headphones: boolean; mode: "audio"; calibrationMs: number | null };
export const SOLO_DEFAULTS: SoloSettings = { beatId: null, bars: 16, countIn: true, words: true, headphones: false, mode: "audio", calibrationMs: null };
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
    const from = Math.floor(beat * interval), to = Math.min(buffer.length, Math.floor((beat + 1) * interval));
    let sum = 0;
    for (const data of channels) for (let i = from; i < to; i++) { const v = data[i] ?? 0; sum += v * v; }
    return to > from && channels.length ? Math.sqrt(sum / ((to - from) * channels.length)) : 0;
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
  if (supported.echoCancellation) audio.echoCancellation = !headphones;
  if (supported.noiseSuppression) audio.noiseSuppression = !headphones;
  if (supported.autoGainControl) audio.autoGainControl = !headphones;
  return audio;
}
export function readSoloSettings(uid: string): SoloSettings {
  try {
    const v = JSON.parse(localStorage.getItem(`br_solo:${uid}`) ?? "null");
    if (!v) return { ...SOLO_DEFAULTS };
    return { ...SOLO_DEFAULTS, beatId: typeof v.beatId === "string" ? v.beatId : null, bars: [8, 16, 32].includes(v.bars) ? v.bars : 16, countIn: v.countIn !== false, words: v.words !== false, headphones: v.headphones === true, calibrationMs: Number.isFinite(v.calibrationMs) ? v.calibrationMs : null };
  } catch { return { ...SOLO_DEFAULTS }; }
}
function bounded<T>(promise: Promise<T>, message: string, ms = 15000): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([promise, new Promise<T>((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); })]).finally(() => clearTimeout(timer));
}
export type SoloLifecycle = "idle" | "running" | "suspended" | "closed";
export type SoloTimeline = { startAt: number; bpm: number; bars: 8 | 16 | 32; duration: number; endAt: number; countInAt: number | null; calibrationMs: number | null; captureStartedAt: number | null; peaks: number[] };
/** Scoped to solo Record only: never taps or reuses the live-call context. */
export class SoloAudioEngine {
  context: AudioContext | null = null;
  mic: MediaStream | null = null;
  micGain: GainNode | null = null;
  monitorGain: GainNode | null = null;
  micAnalyser: AnalyserNode | null = null;
  beatGain: GainNode | null = null;
  beatMonitorGain: GainNode | null = null;
  beatAnalyser: AnalyserNode | null = null;
  recordingBus: MediaStreamAudioDestinationNode | null = null;
  buffer: AudioBuffer | null = null;
  bufferId: string | null = null;
  onState: (state: SoloLifecycle) => void = () => {};
  onDisconnect: () => void = () => {};
  private micSource: MediaStreamAudioSourceNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private clicks: OscillatorNode[] = [];
  private generation = 0;
  private micJob: Promise<void> | null = null;
  private micHeadphones: boolean | null = null;
  session: SoloTimeline | null = null;

  /** Must be called synchronously in a click handler before fetching/permissions. */
  async resume() {
    if (!this.context || this.context.state === "closed") {
      const Ctor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) throw new Error("This browser doesn't support recording audio. Try Safari or Chrome.");
      this.context = new Ctor({ latencyHint: "interactive" });
      const c = this.context;
      this.recordingBus = c.createMediaStreamDestination();
      this.beatGain = c.createGain(); this.beatGain.gain.value = .7;
      this.beatAnalyser = this.analyser(c);
      this.beatMonitorGain = c.createGain(); this.beatMonitorGain.gain.value = 1;
      this.beatGain.connect(this.beatAnalyser); this.beatAnalyser.connect(this.beatMonitorGain); this.beatMonitorGain.connect(c.destination);
      this.beatGain.connect(this.recordingBus);
      c.onstatechange = () => this.onState(c.state === "running" ? "running" : c.state === "closed" ? "closed" : "suspended");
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
        this.mic = stream; this.micHeadphones = headphones;
        this.micSource = c.createMediaStreamSource(stream); this.micGain = c.createGain();
        this.micAnalyser = this.analyser(c); this.monitorGain = c.createGain(); this.monitorGain.gain.value = 0;
        this.micSource.connect(this.micGain); this.micGain.connect(this.micAnalyser);
        this.micSource.connect(this.monitorGain); this.monitorGain.connect(c.destination);
        if (this.recordingBus) this.micGain.connect(this.recordingBus);
        stream.getTracks().forEach((t) => { t.onended = () => { this.clearMic(); this.onDisconnect(); }; });
      } catch (e) { expired = true; throw e; }
      finally { this.micJob = null; }
    })();
    return this.micJob;
  }
  async loadBeat(beat: Beat) {
    const c = this.context; if (!c) throw new Error("Audio is not ready.");
    if (!beat.audioPath) throw new Error("This beat has no playable audio. Choose another beat.");
    if (this.bufferId === beat.id && this.buffer) return this.buffer;
    const gen = this.generation;
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const url = await bounded(audioUrl(beat.audioPath), "Couldn't load the beat. Try again.");
      if (!url) throw new Error("Couldn't load the beat. Choose another beat or try again.");
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error("Couldn't download the beat. Try again.");
      const buffer = await bounded(c.decodeAudioData(await response.arrayBuffer()), "Beat decoding timed out. Choose another beat.", 20000);
      if (gen !== this.generation) throw new Error("Recording flow closed.");
      this.buffer = buffer; this.bufferId = beat.id; return buffer;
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
  prepare(bpm: number, settings: SoloSettings) {
    const duration = recordingDuration(settings.bars, bpm);
    if (!this.context || !this.buffer || duration === null) throw new Error("Choose a beat with a valid BPM.");
    if (this.context.state !== "running") throw new Error("Audio is paused. Tap Try again to resume.");
    // Prepare expensive work before choosing a scheduling origin. Capture is not implemented yet.
    const peaks = computeBeatPeaks(this.buffer, bpm, settings.bars * 4);
    const origin = this.now + .15;
    const startAt = origin + (settings.countIn ? 4 * 60 / bpm : 0);
    this.session = { startAt, bpm, bars: settings.bars, duration, endAt: startAt + duration, countInAt: settings.countIn ? origin : null, calibrationMs: settings.calibrationMs, captureStartedAt: null, peaks };
    return this.session;
  }
  /** Step 2A schedules listening only. Media capture is deliberately deferred. */
  beginTake(bpm: number, settings: SoloSettings) {
    this.stopTake();
    try {
      const session = this.prepare(bpm, settings);
      if (session.countInAt !== null) this.metronome(session.bpm, 4, session.countInAt);
      this.playAt(session.startAt, session.duration);
      return session;
    } catch (error) {
      this.stopTake();
      throw error;
    }
  }
  stopTake() { this.stopPlayback(); this.stopClicks(); this.session = null; }
  setMix(mix: { beat: number; voice: number; mic: number }, headphones: boolean) {
    const c = this.context; if (!c) return;
    const set = (node: GainNode | null, value: number, max: number) => node?.gain.setTargetAtTime(Math.max(0, Math.min(max, value)), c.currentTime, .02);
    set(this.beatMonitorGain, mix.beat, 1);
    set(this.monitorGain, headphones ? mix.voice : 0, 1);
    set(this.micGain, mix.mic, 2);
  }
  playAt(startAt: number, duration: number, offset = 0) {
    const c = this.context; if (!c || !this.buffer || !this.beatGain) throw new Error("Beat audio isn't ready.");
    this.stopPlayback(); const source = c.createBufferSource(); source.buffer = this.buffer; source.loop = true; source.connect(this.beatGain);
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
    this.mic?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); this.mic = null; this.micHeadphones = null;
    this.micSource?.disconnect(); this.micGain?.disconnect(); this.micAnalyser?.disconnect(); this.monitorGain?.disconnect();
    this.micSource = null; this.micGain = null; this.micAnalyser = null; this.monitorGain = null;
  }
  dispose() {
    this.generation++; this.stopPlayback(); this.stopClicks(); this.clearMic(); this.session = null;
    this.beatGain?.disconnect(); this.beatAnalyser?.disconnect(); this.beatMonitorGain?.disconnect(); this.recordingBus?.disconnect();
    const c = this.context; this.context = null; this.buffer = null; this.bufferId = null;
    if (c) { c.onstatechange = null; void c.close().catch(() => {}); }
    this.onState("idle");
  }
}