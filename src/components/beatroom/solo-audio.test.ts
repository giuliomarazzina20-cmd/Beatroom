import { afterEach, describe, expect, it, vi } from "vitest";
import { computeBeatPeaks, durationLabel, micConstraints, recordingDuration, signalLevel, SOLO_DEFAULTS, SoloAudioEngine, readSoloSettings, timingAdjustment } from "./solo-audio";

describe("solo interruption recovery", () => {
  afterEach(() => vi.unstubAllGlobals());
  function setup() {
    const instances: Recorder[] = [];
    class Recorder {
      static isTypeSupported() { return true; }
      state = "inactive"; mimeType = "audio/webm";
      onstart?: () => void; onstop?: () => void; onerror?: () => void;
      ondataavailable?: (event: { data: Blob }) => void;
      constructor() { instances.push(this); }
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; queueMicrotask(() => { this.ondataavailable?.({ data: new Blob(["last samples"], { type: this.mimeType }) }); this.onstop?.(); }); }
    }
    vi.stubGlobal("MediaRecorder", Recorder);
    const engine = new SoloAudioEngine();
    const context = { currentTime: 10, state: "running", decodeAudioData: vi.fn(async () => ({ duration: 2 })) };
    engine.context = context as unknown as AudioContext;
    engine.mic = { active: true } as MediaStream; engine.micGain = {} as GainNode;
    engine.voiceBus = { stream: {} } as MediaStreamAudioDestinationNode;
    engine.buffer = { duration: 126.084, sampleRate: 4, numberOfChannels: 1, length: 505, getChannelData: () => new Float32Array(505) } as unknown as AudioBuffer;
    vi.spyOn(engine, "playAt").mockImplementation(() => {});
    const stopBeat = vi.spyOn(engine, "stopPlayback");
    engine.beginTake(90, { ...SOLO_DEFAULTS, countIn: false }, true);
    instances[0]?.onstart?.();
    return { engine, context, recorder: instances[0], stopBeat };
  }
  it("unsolicited recorder stop finalizes real final chunks once at the interruption time", async () => {
    const { engine, context, recorder } = setup();
    let completion: Promise<import("./solo-audio").SoloCaptureResult> | undefined;
    const notify = vi.fn(() => { completion = engine.finishCapture(); }); engine.onInterruption = notify;
    context.currentTime = 12; recorder?.stop();
    await Promise.resolve(); const result = await completion;
    expect(notify).toHaveBeenCalledOnce(); expect(result?.stoppedAt).toBe(12);
    expect(await result?.blob.text()).toBe("last samples"); expect(result?.fileDuration).toBe(2);
    expect(engine.capturing).toBe(false); expect(engine.session).toBeNull();
  });
  it("suspension stops capture immediately and preserves frozen clock time even if UI handling is delayed", async () => {
    const { engine, context, recorder, stopBeat } = setup(); const notify = vi.fn(); engine.onInterruption = notify;
    context.currentTime = 11; context.state = "suspended";
    engine.interruptCapture("Audio interrupted"); engine.interruptCapture("Repeated event");
    expect(recorder?.state).toBe("inactive"); expect(stopBeat).toHaveBeenCalled(); expect(notify).toHaveBeenCalledOnce();
    context.currentTime = 20; const result = await engine.finishCapture();
    expect(result.stoppedAt).toBe(11); expect(result.blob.size).toBeGreaterThan(0);
  });
  it("intentional finish and rollback never notify an interruption", async () => {
    const { engine } = setup(); const notify = vi.fn(); engine.onInterruption = notify;
    await engine.finishCapture(); expect(notify).not.toHaveBeenCalled();
    engine.beginTake(90, { ...SOLO_DEFAULTS, countIn: false }, true);
    engine.stopTake(); await Promise.resolve(); expect(notify).not.toHaveBeenCalled(); expect(engine.capturing).toBe(false);
  });
});

describe("Solo Ready rules", () => {
  it("Review retains its own beat buffer when the next beat replaces the engine preview", async () => {
    const engine = new SoloAudioEngine();
    const a = { duration: 20 } as AudioBuffer, b = { duration: 30 } as AudioBuffer, voice = { duration: 4 } as AudioBuffer;
    engine.context = { state: "running", decodeAudioData: async () => voice } as unknown as AudioContext;
    vi.spyOn(engine, "loadBeat").mockResolvedValue(a);
    await engine.prepareReview("take-a", new Blob(["voice-a"]), { id: "a", audioPath: "a.mp3", title: "A", producer: "a", bpm: 90, duration: "0:20", genre: "", mood: "" });
    engine.buffer = b;
    expect(engine.reviewSources("take-a")).toEqual({ voice, beat: a });
  });
  it("a canceled Review decode cannot overwrite a newer take", async () => {
    const engine = new SoloAudioEngine(); let resolveOld: ((v: AudioBuffer) => void) | undefined;
    const oldVoice = new Promise<AudioBuffer>((resolve) => { resolveOld = resolve; });
    const voice = { duration: 3 } as AudioBuffer, beat = { duration: 10 } as AudioBuffer;
    engine.context = { state: "running", decodeAudioData: vi.fn().mockReturnValueOnce(oldVoice).mockResolvedValue(voice) } as unknown as AudioContext;
    vi.spyOn(engine, "loadBeat").mockResolvedValue(beat);
    const b = { id: "a", audioPath: "a.mp3", title: "A", producer: "a", bpm: 90, duration: "0:10", genre: "", mood: "" };
    const old = engine.prepareReview("old", new Blob(["old"]), b); const rejected = expect(old).rejects.toThrow("Review request cancelled.");
    await Promise.resolve(); await Promise.resolve(); engine.discardReview();
    await engine.prepareReview("new", new Blob(["new"]), b);
    resolveOld?.({ duration: 5 } as AudioBuffer); await rejected;
    expect(engine.reviewSources("old")).toBeNull(); expect(engine.reviewSources("new")?.voice).toBe(voice);
  });
  it("defaults to audio, full beat, count-in and prompts, no headphone assumption", () => {
    expect(SOLO_DEFAULTS).toEqual({ beatId: null, countIn: true, words: true, headphones: false, mode: "audio", calibrationMs: null });
  });
  it.each([[8, "00:21"], [16, "00:43"], [32, "01:25"]])("calculates %i bars at 90 BPM", (bars, display) => {
    expect(recordingDuration(bars, 90)).toBeCloseTo(bars * 4 * 60 / 90);
    expect(durationLabel(recordingDuration(bars, 90))).toBe(display);
  });
  it("requires actual positive finite BPM", () => {
    for (const bpm of [0, -90, NaN, Infinity]) expect(recordingDuration(16, bpm)).toBeNull();
    expect(recordingDuration(16, 120)).toBe(32);
  });
  it("uses RMS dBFS, clamps silence and flags near-full-scale clipping", () => {
    expect(signalLevel(new Float32Array([.5, -.5])).db).toBeCloseTo(-6.0206);
    expect(signalLevel(new Float32Array([0])).db).toBe(-60);
    expect(signalLevel(new Float32Array([.99])).clipping).toBe(true);
    expect(signalLevel(new Float32Array([.9])).clipping).toBe(false);
    expect(signalLevel(new Float32Array([2])).db).toBe(0);
  });
  it("computes per-beat peaks in 60/BPM intervals, ending at the real file boundary, and caches it", () => {
    const buffer = { sampleRate: 4, numberOfChannels: 1, length: 8, getChannelData: () => new Float32Array([.5, -.5, .5, -.5, 1, -1, 1, -1]) } as unknown as AudioBuffer;
    expect(computeBeatPeaks(buffer, 60, 3)).toEqual([.5, 1, 0]);
    expect(computeBeatPeaks(buffer, 60, 3)).toBe(computeBeatPeaks(buffer, 60, 3));
  });
  it("averages eight manual taps independently of hardware latency", () => {
    const clicks = Array.from({ length: 8 }, (_, i) => i + 1);
    expect(timingAdjustment(clicks.map((v) => v + .08), clicks)).toBe(80);
    expect(() => timingAdjustment([1.08, 2.08], clicks)).toThrow();
  });
  it("requests unprocessed acoustic capture so speaker beat is not cancelled", () => {
    const supported = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    expect(micConstraints(true, supported)).toEqual({ echoCancellation: false, noiseSuppression: false, autoGainControl: false });
    expect(micConstraints(false, supported)).toEqual({ echoCancellation: false, noiseSuppression: false, autoGainControl: false });
    expect(micConstraints(true, {})).toEqual({});
  });
  it("changes listening gains without changing the recorded beat level and prevents speaker monitoring", () => {
    const engine = new SoloAudioEngine();
    const gain = () => ({ gain: { value: .7, setTargetAtTime: vi.fn() } }) as unknown as GainNode;
    engine.context = { currentTime: 10 } as AudioContext;
    engine.beatGain = gain(); engine.beatMonitorGain = gain(); engine.monitorGain = gain(); engine.micGain = gain();
    engine.setMix({ beat: .4, voice: .5, mic: 1.6 }, true);
    expect(engine.beatGain.gain.value).toBe(.7);
    expect(engine.beatMonitorGain.gain.setTargetAtTime).toHaveBeenCalledWith(.4, 10, .02);
    expect(engine.monitorGain.gain.setTargetAtTime).toHaveBeenCalledWith(.5, 10, .02);
    expect(engine.micGain.gain.setTargetAtTime).toHaveBeenCalledWith(1.6, 10, .02);
    engine.setMix({ beat: 1, voice: 1, mic: 1 }, false);
    expect(engine.monitorGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 10, .02);
  });
  it("anchors take playback after all four scheduled count-in clicks", () => {
    const engine = new SoloAudioEngine();
    engine.context = { currentTime: 10, state: "running" } as AudioContext;
    engine.buffer = { sampleRate: 4, numberOfChannels: 1, length: 8, duration: 16, getChannelData: () => new Float32Array(8) } as unknown as AudioBuffer;
    const metronome = vi.spyOn(engine, "metronome").mockReturnValue([10.15, 10.65, 11.15, 11.65]);
    const play = vi.spyOn(engine, "playAt").mockImplementation(() => {});
    const session = engine.beginTake(120, { ...SOLO_DEFAULTS });
    expect(metronome).toHaveBeenCalledWith(120, 4, 10.15);
    expect(session).toMatchObject({ startAt: 12.15, bpm: 120, bars: 8, duration: 16, endAt: 28.15, countInAt: 10.15, captureStartedAt: null, calibrationMs: null });
    expect(play).toHaveBeenCalledWith(12.15, 16);
  });
});

function scheduledEngine() {
  const engine = new SoloAudioEngine();
  const oscillators: { frequency: { value: number }; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }[] = [];
  const sources: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }[] = [];
  const context = { currentTime: 10, state: "running", destination: {},
    createOscillator: () => { const node = { frequency: { value: 0 }, start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn() }; oscillators.push(node); return node; },
    createGain: () => ({ gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() }),
    createBufferSource: () => { const node = { start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn() }; sources.push(node); return node; },
  };
  engine.context = context as unknown as AudioContext;
  engine.buffer = { sampleRate: 4, numberOfChannels: 1, length: 8, duration: 16, getChannelData: () => new Float32Array(8) } as unknown as AudioBuffer;
  engine.beatGain = {} as GainNode;
  return { engine, context, oscillators, sources };
}
describe("Solo scheduled audio timeline", () => {
  it("schedules exactly four clicks, higher first tone and beat on the following downbeat", () => {
    const { engine, oscillators, sources } = scheduledEngine();
    const session = engine.beginTake(120, { ...SOLO_DEFAULTS });
    expect(oscillators).toHaveLength(4);
    expect(oscillators.map((o) => o.frequency.value)).toEqual([1200, 850, 850, 850]);
    expect(oscillators.map((o) => o.start.mock.calls[0]?.[0])).toEqual([10.15, 10.65, 11.15, 11.65]);
    expect(sources[0]?.start).toHaveBeenCalledWith(session.startAt, 0);
    expect(session.startAt).toBe(10.15 + 4 * .5);
    expect(sources[0]?.stop).toHaveBeenCalledWith(session.endAt);
  });
  it("skips clicks entirely when disabled and retains separate unknown capture timing", () => {
    const { engine, oscillators, sources } = scheduledEngine();
    const session = engine.beginTake(120, { ...SOLO_DEFAULTS, countIn: false, calibrationMs: 80 });
    expect(oscillators).toHaveLength(0);
    expect(session).toMatchObject({ startAt: 10.15, endAt: 26.15, duration: 16, countInAt: null, captureStartedAt: null, calibrationMs: 80 });
    expect(sources[0]?.start).toHaveBeenCalledWith(10.15, 0);
  });
  it("rejects a suspended context without scheduling or retaining a take", () => {
    const { engine, context, oscillators, sources } = scheduledEngine();
    context.state = "suspended";
    expect(() => engine.beginTake(120, { ...SOLO_DEFAULTS })).toThrow("Audio is paused");
    expect(engine.session).toBeNull(); expect(oscillators).toHaveLength(0); expect(sources).toHaveLength(0);
  });
  it("cancels all pending click and beat starts before a new take, then clears on stop", () => {
    const { engine, context, oscillators, sources } = scheduledEngine();
    const first = engine.beginTake(120, { ...SOLO_DEFAULTS });
    context.currentTime = 10.2;
    const second = engine.beginTake(120, { ...SOLO_DEFAULTS });
    expect(second.startAt).toBeGreaterThan(first.startAt);
    for (const click of oscillators.slice(0, 4)) expect(click.stop).toHaveBeenLastCalledWith();
    expect(sources[0]?.stop).toHaveBeenLastCalledWith();
    expect(sources[0]?.disconnect).toHaveBeenCalled();
    engine.stopTake();
    for (const click of oscillators.slice(4)) expect(click.stop).toHaveBeenLastCalledWith();
    expect(sources[1]?.stop).toHaveBeenLastCalledWith(); expect(engine.session).toBeNull();
  });
  it("rolls back clicks and session if beat scheduling fails", () => {
    const { engine, oscillators } = scheduledEngine();
    vi.spyOn(engine, "playAt").mockImplementation(() => { throw new Error("failed"); });
    expect(() => engine.beginTake(120, { ...SOLO_DEFAULTS })).toThrow("failed");
    expect(engine.session).toBeNull();
    for (const click of oscillators) expect(click.stop).toHaveBeenLastCalledWith();
  });
});
it("records the entire decoded beat including a partial final bar", () => {
  const engine = new SoloAudioEngine();
  engine.context = { currentTime: 10, state: "running" } as AudioContext;
  engine.buffer = { duration: 183.25, sampleRate: 4, numberOfChannels: 1, length: 733, getChannelData: () => new Float32Array(733) } as unknown as AudioBuffer;
  vi.spyOn(engine, "playAt").mockImplementation(() => {});
  vi.spyOn(engine, "metronome").mockReturnValue([]);
  const session = engine.beginTake(120, { ...SOLO_DEFAULTS });
  expect(session.duration).toBe(183.25);
  expect(session.bars).toBe(92);
  expect(session.endAt - session.startAt).toBeCloseTo(183.25);
});

it("releases camera tracks together with microphone after solo capture", () => {
  const engine = new SoloAudioEngine();
  const stop = vi.fn();
  engine.camera = { getTracks: () => [{ stop }] } as unknown as MediaStream;
  engine.releaseMic();
  expect(stop).toHaveBeenCalledOnce();
  expect(engine.camera).toBeNull();
});

it.each([8, 16, 32])("ignores legacy %i-bar settings for a 126-second beat", (bars) => {
  vi.stubGlobal("localStorage", { getItem: () => JSON.stringify({ bars, calibrationMs: 80, headphones: true }) });
  const settings = readSoloSettings("test");
  expect(settings).not.toHaveProperty("bars");
  expect(settings.calibrationMs).toBe(80);
  const { engine } = scheduledEngine();
  engine.buffer = { duration: 126, sampleRate: 4, numberOfChannels: 1, length: 504, getChannelData: () => new Float32Array(504) } as unknown as AudioBuffer;
  const session = engine.beginTake(90, { ...settings, bars } as typeof settings);
  expect(session.duration).toBe(126);
  expect(session.bars).toBe(48);
  expect(session.endAt - session.startAt).toBeCloseTo(126);
  vi.unstubAllGlobals();
});
it.each([0, NaN, Infinity])("rejects invalid decoded duration %s instead of a fallback", (duration) => {
  const { engine } = scheduledEngine();
  engine.buffer = { duration } as AudioBuffer;
  expect(() => engine.beginTake(90, SOLO_DEFAULTS)).toThrow();
  expect(engine.session).toBeNull();
});
it("replans from the next beat's duration, never the previous session", () => {
  const { engine } = scheduledEngine();
  const buffer = (duration: number) => ({ duration, sampleRate: 4, numberOfChannels: 1, length: Math.ceil(duration * 4), getChannelData: () => new Float32Array(Math.ceil(duration * 4)) }) as unknown as AudioBuffer;
  engine.buffer = buffer(126);
  expect(engine.beginTake(90, SOLO_DEFAULTS).duration).toBe(126);
  engine.buffer = buffer(183.25);
  const next = engine.beginTake(120, SOLO_DEFAULTS);
  expect(next.duration).toBe(183.25);
  expect(next.bars).toBe(92);
  expect(next.peaks).toHaveLength(368);
});

describe("Review live voice replacement", () => {
  const setup = () => {
    const sources: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn>; connect: ReturnType<typeof vi.fn> }[] = [];
    const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn() });
    const ctx = { currentTime: 10, destination: {},
      createGain: () => ({ gain: param(), connect: vi.fn(), disconnect: vi.fn() }),
      createDynamicsCompressor: () => ({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect: vi.fn(), disconnect: vi.fn() }),
      createBufferSource: () => { const s = { start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn() }; sources.push(s); return s; },
      decodeAudioData: async () => ({ duration: 30 }), state: "running",
    };
    const engine = new SoloAudioEngine(); engine.context = ctx as unknown as AudioContext;
    engine.buffer = { duration: 30 } as AudioBuffer;
    vi.spyOn(engine, "loadBeat").mockResolvedValue(engine.buffer);
    return { engine, sources, ctx };
  };
  it("keeps beat scheduled once through rapid timing updates, seek and stop", async () => {
    const { engine, sources, ctx } = setup();
    await engine.prepareReview("t", new Blob(["test"]), {} as import("./data").Beat);
    engine.playReview("t", { from: 0, remaining: 10, voiceDelay: 0, voiceOffset: .3, beatOffset: 0 });
    const beat = sources[0]; const voice = sources[1];
    ctx.currentTime = 12;
    for (const offset of [2.1, 2.5, 2.295, 2.303]) engine.updateReviewTiming("t", { remaining: 8.06, voiceDelay: 0, voiceOffset: offset });
    expect(beat?.start).toHaveBeenCalledOnce(); expect(beat?.stop).toHaveBeenCalledTimes(1);
    expect(voice?.stop).toHaveBeenCalledWith(12.005);
    expect(sources.at(-1)?.start.mock.calls[0]?.slice(0, 2)).toEqual([12, 2.303]);
    expect(sources.at(-1)?.start.mock.calls[0]?.[2]).toBeCloseTo(8.06);
    engine.stopReview(); expect(beat?.stop).toHaveBeenCalledTimes(2);
    engine.playReview("t", { from: 5, remaining: 5, voiceDelay: 0, voiceOffset: 5.3, beatOffset: 5 });
    expect(sources.at(-1)?.start.mock.calls[0]?.slice(0, 2)).toEqual([12.06, 5.3]);
    expect(sources.at(-1)?.start.mock.calls[0]?.[2]).toBeCloseTo(5);
  });
  it("speaker playback never creates a digital beat source even with stale gains", async () => {
    const { engine, sources } = setup();
    await engine.prepareReview("t", new Blob(["test"]), {} as import("./data").Beat);
    engine.playReview("t", { from: 0, remaining: 10, voiceDelay: 0, voiceOffset: .3, beatOffset: 0 }, { voice: .9, beat: 0 }, false);
    expect(sources).toHaveLength(1);
    expect(sources[0]?.start.mock.calls[0]?.slice(0, 2)).toEqual([10.06, .3]);
    expect(sources[0]?.start.mock.calls[0]?.[2]).toBeCloseTo(10);
  });
});
