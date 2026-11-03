import { describe, expect, it } from "vitest";
import { pickVoiceMime, type SoloTimeline } from "./solo-audio";
import { buildSoloTake, musicalDurationAt } from "./solo-take";

const session: SoloTimeline = { startAt: 10, bpm: 120, bars: 8, duration: 16, endAt: 26, countInAt: 8, calibrationMs: 40, captureStartedAt: null, peaks: [] };
const base = { session, beat: { id: "db:1", title: "T", audioPath: "p/b/x.mp3" }, words: [], gains: { mic: 1, voiceMonitor: 0, beatMonitor: 1 } };

describe("Solo take capture", () => {
  it("picks only a recorder-supported type", () => {
    expect(pickVoiceMime((m) => m === "audio/webm")).toBe("audio/webm");
    expect(pickVoiceMime(() => false)).toBe("");
  });
  it("uses real played time when stopped early, capped at bar length", () => {
    expect(musicalDurationAt(session, 15)).toBe(5);
    expect(musicalDurationAt(session, 40)).toBe(16);
    expect(musicalDurationAt(session, 9)).toBe(0);
  });
  it("marks an empty capture as failed with no audio", () => {
    const t = buildSoloTake({ ...base, capture: { blob: new Blob([]), stoppedAt: 12 }, error: null });
    expect(t.status).toBe("failed");
    expect(t.audio).toBeNull();
  });
  it("keeps unknown timing as null, never zero, and does not apply calibration", () => {
    const t = buildSoloTake({ ...base, capture: { blob: new Blob(["x"]), mime: "audio/webm", fileDuration: 3, captureStartedAt: null, stoppedAt: 13 }, error: null });
    expect(t.status).toBe("ready");
    expect(t.timing.captureStartedAt.value).toBeNull();
    expect(t.timing.preroll.kind).toBe("unknown");
    expect(t.timing.alignmentOffsetMs.value).toBeNull();
    expect(t.timing.calibrationApplied).toBe(false);
    expect(t.voicePeaks).toBeNull();
  });
  it("estimates preroll from capture start before the beat", () => {
    const t = buildSoloTake({ ...base, capture: { blob: new Blob(["x"]), captureStartedAt: 7.5, stoppedAt: 26 }, error: null });
    expect(t.timing.preroll).toMatchObject({ value: 2.5, kind: "estimated" });
  });
  it("remembers whether the take was recorded with headphones", () => {
    const capture = { blob: new Blob(["x"]), stoppedAt: 26 };
    expect(buildSoloTake({ ...base, capture, error: null, headphones: false }).headphones).toBe(false);
    expect(buildSoloTake({ ...base, capture, error: null }).headphones).toBe(true);
  });
});

import { reviewPreroll, reviewSchedule } from "./solo-take";
describe("Solo review alignment", () => {
  it("skips voice preroll once so voice and beat share t=0", () => {
    expect(reviewSchedule({ from: 0, length: 16, preroll: 2.5, beatLength: 30 })).toMatchObject({ voiceOffset: 2.5, voiceDelay: 0, beatOffset: 0, remaining: 16 });
    expect(reviewSchedule({ from: 10, length: 16, preroll: 2.5, beatLength: 30 })).toMatchObject({ voiceOffset: 12.5, beatOffset: 10, remaining: 6 });
  });
  it("delays voice when the file starts after the beat", () => {
    expect(reviewSchedule({ from: 0, length: 16, preroll: -0.2, beatLength: 30 })).toMatchObject({ voiceDelay: 0.2, voiceOffset: 0 });
  });
  it("wraps the looping beat and clamps seeks to the take", () => {
    expect(reviewSchedule({ from: 35, length: 40, preroll: 0, beatLength: 30 }).beatOffset).toBeCloseTo(5);
    expect(reviewSchedule({ from: 99, length: 16, preroll: 0, beatLength: 30 })).toMatchObject({ from: 16, remaining: 0 });
  });
  it("falls back to file-end alignment when capture start is unknown", () => {
    const t = buildSoloTake({ ...base, capture: { blob: new Blob(["x"]), stoppedAt: 20, fileDuration: 12.5 }, error: null });
    expect(reviewPreroll(t)).toEqual({ value: 2.5, kind: "fallback" });
  });
});

import { insertTake, type SoloTake } from "./solo-take";
const readyTake = (id: string, beatId = "db:1"): SoloTake => ({ ...buildSoloTake({ ...base, capture: { blob: new Blob(["x"]), stoppedAt: 26 }, error: null }), id, beat: { id: beatId, title: "T", audioPath: null } });
describe("Solo session take collection", () => {
  it("appends each finalized take once, in order", () => {
    const a = readyTake("a"), b = readyTake("b", "db:2");
    const list = insertTake(insertTake([], a), b);
    expect(list.map((t) => t.id)).toEqual(["a", "b"]);
    expect(list[1]?.beat.id).toBe("db:2");
  });
  it("replaces the retake target in place only when the new take is ready", () => {
    const a = readyTake("a"), b = readyTake("b");
    const replaced = insertTake([a, b], readyTake("b2"), "b");
    expect(replaced.map((t) => t.id)).toEqual(["a", "b2"]);
  });
  it("keeps the previous take when a retake fails", () => {
    const a = readyTake("a");
    const failed = { ...readyTake("a2"), status: "failed" as const, audio: null, error: "No audio was captured." };
    const list = insertTake([a], failed, "a");
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe("a");
  });
  it("appends when the retake target is no longer in the session", () => {
    const list = insertTake([readyTake("a")], readyTake("b"), "missing");
    expect(list.map((t) => t.id)).toEqual(["a", "b"]);
  });
});
