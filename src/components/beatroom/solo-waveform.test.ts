import { describe, expect, it } from "vitest";
import { barMarkers, peakFraction, snapTrim, voicePeaksFrom } from "./solo-waveform";

describe("MirroredWaveform helpers", () => {
  it("maps −50…0 dBFS onto the height, quiet captured audio to the minimum and unrecorded to nothing", () => {
    expect(peakFraction(1)).toBe(1);
    expect(peakFraction(10 ** (-25 / 20))).toBeCloseTo(.5);
    expect(peakFraction(.001)).toBe(0);
    expect(peakFraction(0)).toBe(0);
    expect(peakFraction(null)).toBeNull();
  });
  it("labels four bar markers for 8, 16 and 32 bars", () => {
    expect(barMarkers(8)).toEqual([1, 3, 5, 7]);
    expect(barMarkers(16)).toEqual([1, 5, 9, 13]);
    expect(barMarkers(32)).toEqual([1, 9, 17, 25]);
  });
  it("reads voice peaks with the preroll applied once and marks unrecorded beats as null", () => {
    // 1 sample/s, 60 BPM → one sample per beat; file starts 1 s before the beat.
    const ch = [new Float32Array([.9, .25, -.5, 0])];
    expect(voicePeaksFrom(ch, 1, 1, 60, 5, 3)).toEqual([.25, .5, 0, null, null]);
  });
  it("snaps trim to beats, allows the real end of a stopped take and never crosses", () => {
    expect(snapTrim("start", 1.3, 1, 5.5, 5.5)).toBe(1);
    expect(snapTrim("end", 5.4, 1, 5.5, 0)).toBe(5.5);
    expect(snapTrim("start", 5, 1, 5.5, 3)).toBe(2);
    expect(snapTrim("end", 0, 1, 5.5, 3)).toBe(4);
    expect(snapTrim("end", 0, 1, .4, 0)).toBe(.4);
  });
});
