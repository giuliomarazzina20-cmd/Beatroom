import { describe, expect, it } from "vitest";
import { clampEdit, DEFAULT_MIX, defaultEdit, editPlan, effectivePreroll, exportKey, modeEdit, parseTimingInput, reviewGains, versionTag } from "./solo-export";
import { TIMING_STEP_MS } from "./solo-export";
import { extFor } from "./recorder";

const edit = (p: Partial<ReturnType<typeof defaultEdit>> = {}) => ({ ...defaultEdit(16), ...p });

describe("Solo export plan", () => {
  it("starts at trimStart and lasts trimEnd - trimStart", () => {
    const plan = editPlan(edit({ trimStart: 2, trimEnd: 10 }), .3, 30);
    expect(plan.from).toBe(2);
    expect(plan.remaining).toBe(8);
    expect(plan.beatOffset).toBe(2);
  });
  it("applies preroll exactly once with zero timing", () => {
    const plan = editPlan(edit(), .3, 30);
    expect(plan.voiceOffset).toBeCloseTo(.3);
    expect(plan.voiceDelay).toBe(0);
  });
  it("+200 ms delays the voice, -200 ms moves it earlier", () => {
    expect(effectivePreroll(.3, 200)).toBeCloseTo(.1);
    expect(effectivePreroll(.3, -200)).toBeCloseTo(.5);
    // With no preroll, +200 ms inserts 0.2 s of silence before the voice.
    const late = editPlan(edit({ timingMs: 200 }), 0, 30);
    expect(late.voiceDelay).toBeCloseTo(.2);
    expect(late.voiceOffset).toBe(0);
    expect(editPlan(edit({ timingMs: -200 }), 0, 30).voiceOffset).toBeCloseTo(.2);
  });
  it("loops the beat offset like Review", () => {
    expect(editPlan(edit({ trimStart: 12, trimEnd: 16 }), 0, 10).beatOffset).toBeCloseTo(2);
  });
  it("Voice 0 and Beat 0 silence only that track", () => {
    expect(reviewGains({ voice: 0, beat: 1 })).toEqual({ voice: 0, beat: .9 });
    expect(reviewGains({ voice: 1, beat: 0 })).toEqual({ voice: .9, beat: 0 });
  });
  it("clamps trim and timing to valid ranges", () => {
    const c = clampEdit(edit({ trimStart: 12, trimEnd: 40, timingMs: 999 }), 16);
    expect(c.trimEnd).toBe(16); expect(c.trimStart).toBe(12); expect(c.timingMs).toBe(200);
  });
});

describe("Solo export version", () => {
  it("changes when trim, timing, mix or beat change, and is stable otherwise", () => {
    const a = exportKey("t", "db:1", edit());
    expect(exportKey("t", "db:1", edit())).toBe(a);
    expect(exportKey("t", "db:1", edit({ trimEnd: 15 }))).not.toBe(a);
    expect(exportKey("t", "db:1", edit({ timingMs: 5 }))).not.toBe(a);
    expect(exportKey("t", "db:1", edit({ voice: .5 }))).not.toBe(a);
    expect(exportKey("t", "db:2", edit())).not.toBe(a);
    expect(versionTag(a)).toBe(versionTag(a));
  });
  it("stores MP3 files with an .mp3 extension", () => {
    expect(extFor("audio/mpeg")).toBe("mp3");
  });
});

describe("Headphones vs speaker takes", () => {
  it("keeps the separate voice/beat mix for headphone takes", () => {
    const e = defaultEdit(16, true);
    expect(e.voice).toBe(DEFAULT_MIX.voice);
    expect(e.beat).toBe(DEFAULT_MIX.beat);
  });
  it("plays a no-headphones take as one track: beat layer off, single volume at full", () => {
    const e = defaultEdit(16, false);
    expect(e.voice).toBe(1);
    expect(e.beat).toBe(0);
    expect(reviewGains(e).beat).toBe(0);
  });
});

it("never boosts or normalizes captured audio in Review", () => {
  expect(reviewGains({ voice: .85, beat: .7 })).toEqual({ voice: .765, beat: .63 });
});

describe("voice timing precision", () => {
  it("shifts the voice by exactly the chosen milliseconds", () => {
    const base = editPlan(edit({ timingMs: 0 }), 1, 30, 5);
    expect(editPlan(edit({ timingMs: 6 }), 1, 30, 5).voiceOffset).toBeCloseTo(base.voiceOffset - .006, 6);
    expect(editPlan(edit({ timingMs: -4 }), 1, 30, 5).voiceOffset).toBeCloseTo(base.voiceOffset + .004, 6);
    expect(editPlan(edit({ timingMs: 3 }), 1, 30, 5).voiceOffset).toBeCloseTo(base.voiceOffset - .003, 6);
  });
  it("uses 2 ms steps and keeps manual integer values", () => {
    expect(TIMING_STEP_MS).toBe(2);
    expect(clampEdit(edit({ timingMs: -3 }), 16).timingMs).toBe(-3);
  });
  it("accepts odd manual integers and rejects invalid/empty/out-of-range fields", () => {
    expect(parseTimingInput("+5")).toBe(5);
    expect(parseTimingInput("-3")).toBe(-3);
    expect(clampEdit(edit({ timingMs: 5 + TIMING_STEP_MS }), 16).timingMs).toBe(7);
    for (const text of ["", " ", "-", "2.5", "201", "-201", "abc"]) expect(parseTimingInput(text)).toBeNull();
    expect(parseTimingInput("200")).toBe(200); expect(parseTimingInput("-200")).toBe(-200);
    expect(clampEdit(edit({ timingMs: -202 }), 16).timingMs).toBe(-200);
  });
  it("speaker takes ignore residual timing and digital beat but keep volume/trim", () => {
    const stale = edit({ timingMs: 200, beat: 1, voice: .4, trimStart: 2, trimEnd: 10 });
    expect(modeEdit(stale, false)).toEqual({ ...stale, timingMs: 0, beat: 0 });
    expect(editPlan(stale, .3, 30, 2, false).voiceOffset).toBeCloseTo(2.3);
    expect(reviewGains(stale, false).voice).toBeCloseTo(.36);
    expect(reviewGains(stale, false).beat).toBe(0);
    expect(stale.timingMs).toBe(200);
  });
  it("mode and technical alignment invalidate export cache", () => {
    const a = exportKey("t", "b", edit(), true, .3);
    expect(exportKey("t", "b", edit(), false, .3)).not.toBe(a);
    expect(exportKey("t", "b", edit(), true, .301)).not.toBe(a);
  });
  it.each([200, -200, 2, 5, -3, 0])("timing %i leaves beat, trim, selection duration unchanged", (timingMs) => {
    const e = edit({ timingMs, trimStart: 2, trimEnd: 10 });
    const p = editPlan(e, .3, 30, 4);
    expect(p.beatOffset).toBe(4); expect(p.remaining).toBe(6);
    expect(p.voiceOffset).toBeCloseTo(4.3 - timingMs / 1000);
    expect(e.trimStart).toBe(2); expect(e.trimEnd).toBe(10);
  });
});
