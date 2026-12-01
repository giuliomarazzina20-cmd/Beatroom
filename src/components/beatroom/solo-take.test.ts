import { describe, expect, it } from "vitest";
import { pickVoiceMime, type SoloTimeline } from "./solo-audio";
import { buildSoloTake, musicalDurationAt } from "./solo-take";

const session: SoloTimeline = { startAt: 10, bpm: 120, bars: 8, duration: 16, endAt: 26, countInAt: 8, calibrationMs: 40, captureStartedAt: null, peaks: [] };
const base = { session, beat: { id: "db:1", title: "T", audioPath: "p/b/x.mp3" }, words: [], gains: { mic: 1, voiceMonitor: 0, beatMonitor: 1 } };

describe("Solo take capture", () => {
  it("retains the front/rear preview orientation independently for each finalized take", () => {
    const blob = new Blob(["video"]);
    for (const mirrored of [true, false]) {
      const t = buildSoloTake({ ...base, capture: { blob, stoppedAt: 15, video: { blob, mime: "video/webm", mirrored } }, error: null });
      expect(t.video?.mirrored).toBe(mirrored);
    }
  });
  it("snapshots source metadata, gains and peaks independently of the next capture", () => {
    const beat = { ...base.beat, producer: "producer-a" }, words = ["first"], voicePeaks = [.2];
    const timeline = { ...session, peaks: [.5] }, gains = { ...base.gains };
    const t = buildSoloTake({ ...base, session: timeline, beat, words, voicePeaks, gains, capture: { blob: new Blob(["voice-a"]), stoppedAt: 15 }, error: null });
    beat.audioPath = "beat-b.mp3"; beat.producer = "producer-b"; words[0] = "next"; voicePeaks[0] = .9; timeline.peaks[0] = .8; gains.mic = 2;
    expect(t.beat.audioPath).toBe("p/b/x.mp3"); expect(t.beat.producer).toBe("producer-a");
    expect(t.words).toEqual(["first"]); expect(t.voicePeaks).toEqual([.2]); expect(t.beatPeaks).toEqual([.5]); expect(t.gains.mic).toBe(1);
  });
  it("a decodable count-in-only recording is not a valid performance", () => {
    const take = buildSoloTake({ ...base, capture: { blob: new Blob(["audio"]), fileDuration: 1, stoppedAt: 9 }, error: null });
    expect(take.status).toBe("failed"); expect(take.musicalDuration).toBe(0);
    expect(take.audio?.decodable).toBe(false);
  });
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

import { freestyleNameError, insertTake, selectedSoloTakes, validSoloTake, type SoloTake } from "./solo-take";
const readyTake = (id: string, beatId = "db:1"): SoloTake => ({ ...buildSoloTake({ ...base, capture: { blob: new Blob(["x"]), stoppedAt: 26 }, error: null }), id, beat: { id: beatId, title: "T", audioPath: null } });
describe("Solo session take collection", () => {
  it("does not duplicate a finalized ID", () => {
    const t = readyTake("a"); expect(insertTake(insertTake([], t), t)).toHaveLength(1);
  });
  it("rejects empty and whitespace-only names", () => {
    expect(freestyleNameError("")).not.toBeNull(); expect(freestyleNameError("  \n ")).not.toBeNull();
  });
  it("accepts accented and long names without arbitrary restrictions", () => {
    expect(freestyleNameError("  Libertà è musica  ")).toBeNull(); expect(freestyleNameError("é".repeat(1000))).toBeNull();
  });
  it("selects valid new takes and gives distinct default names", () => {
    const list = insertTake(insertTake([], readyTake("a")), readyTake("b"));
    expect(list.map((t) => t.selected)).toEqual([true, true]); expect(list[0]?.name).not.toEqual(list[1]?.name);
  });
  it("keeps names, selection, beat and edits by ID after removing the middle take", () => {
    const a = { ...readyTake("a"), name: "Libertà", selected: true };
    const b = { ...readyTake("b"), name: "Second", selected: false, edit: { trimStart: 2, trimEnd: 8, voice: .4, beat: .7, timingMs: 5 } };
    const c = { ...readyTake("c", "db:3"), name: "Third", selected: true };
    const list = [a, b, c].filter((t) => t.id !== "b");
    expect(list).toEqual([a, c]); expect(c.edit).toBeUndefined();
    const selected = selectedSoloTakes([a, b, c]); expect(selected.map((t) => [t.id, t.name])).toEqual([["a", "Libertà"], ["c", "Third"]]);
    expect(b.audio?.blob.size).toBeGreaterThan(0);
  });
  it("prepares selected IDs with trimmed names and independent edit versions", () => {
    const edit = { trimStart: 2, trimEnd: 8, voice: .4, beat: .7, timingMs: 5 };
    const t = { ...readyTake("a"), name: "  Città  ", selected: true, edit };
    const selected = selectedSoloTakes([t]); expect(selected[0]).toMatchObject({ id: "a", name: "Città", edit, error: null });
    expect(selected[0]?.edit).not.toBe(edit);
  });
  it("does not select failed or invalid media", () => {
    const failed = { ...readyTake("f"), audio: null, status: "failed" as const };
    expect(insertTake([], failed)[0]?.selected).toBe(false); expect(validSoloTake(failed)).toBe(false);
    expect(selectedSoloTakes([{ ...failed, selected: true }])).toHaveLength(0);
  });
  it("retakes preserve custom names and deselection but do not inherit old edits or save flags", () => {
    const old = { ...readyTake("a"), name: "Custom", selected: false, edit: { trimStart: 2, trimEnd: 8, voice: .4, beat: .7, timingMs: 5 }, saved: { path: "u/a", visibility: "public" as const } };
    const t = insertTake([old], readyTake("a2"), "a")[0];
    expect(t).toMatchObject({ id: "a2", name: "Custom", selected: false }); expect(t?.edit).toBeUndefined(); expect(t?.saved).toBeUndefined(); expect(old.saved.path).toBe("u/a");
  });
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
