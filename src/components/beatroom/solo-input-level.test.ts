import { describe, expect, it } from "vitest";
import { signalLevel } from "./solo-audio";
import { inputClipUntil, inputSegments, INPUT_SEGMENTS } from "./solo-input-level";

describe("Recording microphone meter", () => {
  it("maps real RMS from silence through full scale onto 24 segments", () => {
    expect(INPUT_SEGMENTS).toBe(24);
    expect(inputSegments(signalLevel(new Float32Array([0, 0])).db)).toBe(0);
    expect(inputSegments(signalLevel(new Float32Array([.0316227766, -.0316227766])).db)).toBe(12);
    expect(inputSegments(signalLevel(new Float32Array([1, -1])).db)).toBe(24);
    expect(inputSegments(-90)).toBe(0);
    expect(inputSegments(10)).toBe(24);
  });
  it("detects peaks at 0.98 separately from RMS and holds Clip for two seconds after the last peak", () => {
    const peak = signalLevel(new Float32Array([.981, 0, 0, 0]));
    expect(peak.clipping).toBe(true);
    expect(peak.db).toBeLessThan(-6);
    expect(signalLevel(new Float32Array([.979])).clipping).toBe(false);
    let until = inputClipUntil(peak.clipping, 100, 0);
    expect(until).toBe(2100);
    until = inputClipUntil(true, 500, until);
    expect(until).toBe(2500);
    expect(inputClipUntil(false, 2499, until) > 2499).toBe(true);
    expect(inputClipUntil(false, 2500, until) > 2500).toBe(false);
  });
});