import { describe, expect, it } from "vitest";
import { isAuthError, runSaveQueue, snapshotTake, SAVE_TAKE_ERROR, SAVE_VIDEO_ERROR, type SaveQueueItem } from "./solo-save";
import { exportKey } from "./solo-export";
import type { SoloTake } from "./solo-take";

const take = (id: string, over: Partial<SoloTake> = {}): SoloTake => ({
  id, name: `Take ${id}`, selected: true, status: "ready", error: null,
  audio: { blob: new Blob(["x".repeat(2048)]), mime: "audio/webm", fileDuration: 10, decodable: true },
  video: null, beat: { id: "b1", title: "Beat", audioPath: null }, bpm: 90, bars: 8, words: [],
  musicalDuration: 10,
  timing: { beatStartAt: 1, countInAt: 0, captureStartedAt: { value: 0.5, kind: "estimated", method: "m" }, preroll: { value: 0.5, kind: "estimated", method: "m" }, alignmentOffsetMs: { value: null, kind: "unknown", method: "m" }, calibrationMs: null, calibrationApplied: false, stoppedAt: 11 },
  gains: { mic: 1, voiceMonitor: .8, beatMonitor: 1 }, headphones: true, voicePeaks: null, beatPeaks: null, saved: null,
  ...over,
});
const item = (t: SoloTake): SaveQueueItem => ({ take: t, snap: snapshotTake(t) });

describe("snapshotTake", () => {
  it("freezes each take's preview orientation for Save, Save all and Post", () => {
    const video = { blob: new Blob(["video"]), mime: "video/webm", mirrored: true };
    const t = take("front", { video });
    const snap = snapshotTake(t);
    video.mirrored = false;
    expect(snap.videoMirrored).toBe(true);
    expect(snapshotTake(t).videoMirrored).toBe(false);
    expect(snapshotTake(t).key).not.toBe(snap.key);
    expect(snapshotTake(take("legacy", { video: { blob: video.blob, mime: video.mime } })).videoMirrored).toBe(false);
  });
  it("freezes name and edits so later mutations can't change an in-flight save", () => {
    const t = take("a", { edit: { trimStart: 1, trimEnd: 9, timingMs: 20, voice: .5, beat: .5 } });
    const snap = snapshotTake(t);
    t.name = "renamed later"; if (t.edit) { t.edit.timingMs = -200; t.edit.voice = 1; }
    expect(snap.name).toBe("Take a");
    expect(snap.edit.timingMs).toBe(20);
    expect(snap.edit.voice).toBe(.5);
  });
  it("speaker takes keep their own beat level and voice timing, like headphone takes", () => {
    const snap = snapshotTake(take("b", { headphones: false, edit: { trimStart: 0, trimEnd: 8, timingMs: 150, voice: 1, beat: .7 } }));
    expect(snap.edit.beat).toBe(.7);
    expect(snap.edit.timingMs).toBe(150);
    expect(snap.headphones).toBe(false);
  });
  it("a name-only change keeps the same export key, so the render is reused", () => {
    const t = take("c");
    const k1 = snapshotTake(t).key;
    t.name = "A completely new name";
    expect(snapshotTake(t).key).toBe(k1);
    expect(k1).toContain(exportKey("c", "b1", snapshotTake(t).edit, true, snapshotTake(t).preroll));
  });
  it("invalidates when real sources or output media type change, not just take ID", () => {
    const t = take("source"); const key = snapshotTake(t).key;
    expect(snapshotTake({ ...t, audio: { blob: new Blob(["different"]), mime: "audio/webm", fileDuration: 10, decodable: true } }).key).not.toBe(key);
    expect(snapshotTake({ ...t, video: { blob: new Blob(["video"]), mime: "video/webm" } }).key).not.toBe(key);
    expect(snapshotTake({ ...t, beat: { ...t.beat, audioPath: "new-version.mp3" } }).key).not.toBe(key);
  });
});

describe("runSaveQueue", () => {
  const ok = async () => ({ key: "k", path: "u/p" });
  it("saves one take at a time, in order", async () => {
    const order: string[] = [];
    let inFlight = 0, maxInFlight = 0;
    const items = [item(take("1")), item(take("2")), item(take("3"))];
    const result = await runSaveQueue(items, async (i) => {
      inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      order.push(i.take.id); inFlight--;
      return ok();
    }, () => {});
    expect(order).toEqual(["1", "2", "3"]);
    expect(maxInFlight).toBe(1);
    expect(result).toEqual({ saved: ["1", "2", "3"], failed: [], aborted: false });
  });
  it("one take's failure never cancels the independent ones", async () => {
    const items = [item(take("1")), item(take("2")), item(take("3"))];
    const events: string[] = [];
    const result = await runSaveQueue(items, async (i) => {
      if (i.take.id === "2") throw new Error("network:stored file not reachable");
      return ok();
    }, (e) => events.push(e.type));
    expect(result.saved).toEqual(["1", "3"]);
    expect(result.failed).toEqual([{ id: "2", message: SAVE_TAKE_ERROR }]);
    expect(result.aborted).toBe(false);
    expect(events.filter((e) => e === "saved")).toHaveLength(2);
  });
  it("video takes get the video error message", async () => {
    const v = take("v", { video: { blob: new Blob(["x".repeat(2048)]), mime: "video/webm" } });
    const result = await runSaveQueue([item(v)], async () => { throw new Error("Video export is unavailable on this browser."); }, () => {});
    expect(result.failed[0]?.message).toBe(SAVE_VIDEO_ERROR);
  });
  it("an auth failure suspends the queue: remaining takes are never attempted", async () => {
    const attempted: string[] = [];
    const items = [item(take("1")), item(take("2")), item(take("3"))];
    const result = await runSaveQueue(items, async (i) => {
      attempted.push(i.take.id);
      if (i.take.id === "1") throw new Error("auth:not signed in");
      return ok();
    }, () => {});
    expect(attempted).toEqual(["1"]);
    expect(result).toEqual({ saved: [], failed: [], aborted: true });
  });
  it("retry after an uncertain write resumes without duplicating: saveOne is called once per retried take", async () => {
    const calls: string[] = [];
    const items = [item(take("1"))];
    await runSaveQueue(items, async (i) => { calls.push(i.take.id); throw new Error("record:save failed"); }, () => {});
    const retry = await runSaveQueue(items, async (i) => { calls.push(i.take.id); return ok(); }, () => {});
    expect(calls).toEqual(["1", "1"]); // same operation identity, retried once
    expect(retry.saved).toEqual(["1"]);
  });
});

describe("isAuthError", () => {
  it("matches session and permission failures only", () => {
    expect(isAuthError(new Error("auth:not signed in"))).toBe(true);
    expect(isAuthError(new Error("not signed in"))).toBe(true);
    expect(isAuthError(new Error("upload:401:unauthorized"))).toBe(true);
    expect(isAuthError(new Error("verify:403:forbidden"))).toBe(true);
    expect(isAuthError(new Error("network:offline"))).toBe(false);
    expect(isAuthError(new Error("record:save failed"))).toBe(false);
  });
});
