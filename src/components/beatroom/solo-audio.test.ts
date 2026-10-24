import { describe, expect, it, vi } from "vitest";
import { computeBeatPeaks, durationLabel, micConstraints, recordingDuration, signalLevel, SOLO_DEFAULTS, SoloAudioEngine, timingAdjustment } from "./solo-audio";

describe("Solo Ready rules", () => {
  it("defaults to audio, 16 bars, count-in and prompts, no headphone assumption", () => {
    expect(SOLO_DEFAULTS).toEqual({ beatId: null, bars: 16, countIn: true, words: true, headphones: false, mode: "audio", calibrationMs: null });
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
  it("computes channel RMS in 60/BPM intervals and caches it", () => {
    const buffer = { sampleRate: 4, numberOfChannels: 1, length: 8, getChannelData: () => new Float32Array([.5, -.5, .5, -.5, 1, -1, 1, -1]) } as unknown as AudioBuffer;
    expect(computeBeatPeaks(buffer, 60, 3)).toEqual([.5, 1, 0]);
    expect(computeBeatPeaks(buffer, 60, 3)).toBe(computeBeatPeaks(buffer, 60, 3));
  });
  it("averages eight manual taps independently of hardware latency", () => {
    const clicks = Array.from({ length: 8 }, (_, i) => i + 1);
    expect(timingAdjustment(clicks.map((v) => v + .08), clicks)).toBe(80);
    expect(() => timingAdjustment([1.08, 2.08], clicks)).toThrow();
  });
  it("prefers supported raw capture with headphones and safer speaker capture otherwise", () => {
    const supported = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    expect(micConstraints(true, supported)).toEqual({ echoCancellation: false, noiseSuppression: false, autoGainControl: false });
    expect(micConstraints(false, supported)).toEqual({ echoCancellation: true, noiseSuppression: true, autoGainControl: true });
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
    engine.context = { currentTime: 10 } as AudioContext;
    engine.buffer = { sampleRate: 4, numberOfChannels: 1, length: 8, getChannelData: () => new Float32Array(8) } as unknown as AudioBuffer;
    vi.spyOn(engine, "metronome").mockReturnValue([10.5, 11, 11.5, 12]);
    const play = vi.spyOn(engine, "playAt").mockImplementation(() => {});
    const session = engine.beginTake(120, { ...SOLO_DEFAULTS, bars: 8 });
    expect(session.startAt).toBe(12.5);
    expect(play).toHaveBeenCalledWith(12.5, 16);
  });
});