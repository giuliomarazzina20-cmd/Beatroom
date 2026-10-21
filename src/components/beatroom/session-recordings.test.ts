import { describe, expect, it } from "vitest";
import { SessionRecordings, eligibleBeats, otherFreestylers, playbackDelta, saveSelectedDrafts, replaceSessionRating } from "./session-recordings";

describe("independent call recordings", () => {
  it("numbers three separate segments and preserves each result", async () => {
    const state = new SessionRecordings();
    const drafts = [state.create("a", ["me", "friend"]), state.create("b", ["me"]), state.create("a", ["me"])];
    for (const d of drafts) await state.finalize(d.id, Promise.resolve({ blob: new Blob([String(d.number)]), mime: "audio/webm", secs: d.number * 10 }));
    expect(state.snapshot().map((d) => d.number)).toEqual([1, 2, 3]);
    expect(new Set(state.snapshot().map((d) => d.id)).size).toBe(3);
    expect(state.snapshot().map((d) => d.result?.secs)).toEqual([10, 20, 30]);
  });
  it("makes each segment ready without waiting for another", async () => {
    const state = new SessionRecordings(); const a = state.create("a", []), b = state.create("a", []);
    let finish: (r: null) => void = () => {};
    const pending = new Promise<null>((resolve) => { finish = resolve; });
    state.finalize(b.id, pending);
    await state.finalize(a.id, Promise.resolve({ blob: new Blob(["audio"]), mime: "audio/webm", secs: 3 }));
    expect(state.snapshot().map((d) => d.status)).toEqual(["ready", "processing"]);
    finish(null); await state.ready(b.id).catch(() => {});
    expect(state.snapshot()[1]?.status).toBe("error");
  });
  it("saves only selected custom-named segments and retries without duplicating successes", async () => {
    const state = new SessionRecordings(); const a = state.create("a", []), b = state.create("a", []), c = state.create("b", []);
    state.update(a.id, { name: "Freestyle with Giulio" });
    const calls: string[] = []; let fail = true;
    const save = async (d: typeof a) => { if (d.id === c.id && fail) throw new Error("network"); calls.push(d.name); state.update(d.id, { status: "saved" }); };
    const selected = new Set([a.id, c.id]);
    await expect(saveSelectedDrafts(state.snapshot(), selected, save)).rejects.toThrow("network");
    fail = false; await saveSelectedDrafts(state.snapshot(), selected, save);
    expect(calls).toEqual(["Freestyle with Giulio", "Recording 3"]);
    expect(state.snapshot().find((d) => d.id === b.id)?.status).toBe("recording");
  });
  it("rejects empty saves", async () => {
    await expect(saveSelectedDrafts([], new Set(), async () => { throw new Error("must not execute"); })).rejects.toThrow("Select");
  });
});
describe("session ratings", () => {
  it("retains multiple recipients and replaces only that recipient's rating", () => {
    const rows = [{ sessionId: "call", recipient: "friend", value: 4 }, { sessionId: "call", recipient: "leaver", value: 3 }];
    const result = replaceSessionRating(rows, { sessionId: "call", recipient: "friend", value: 5 }, (a, b) => a.recipient === b.recipient);
    expect(result).toEqual([{ sessionId: "call", recipient: "leaver", value: 3 }, { sessionId: "call", recipient: "friend", value: 5 }]);
  });
  it("excludes exactly 60 seconds and includes cumulative playback above 60 without duplicates", () => {
    const totals = { a: 35 + 30, b: 60, c: 35, d: 90 };
    expect(eligibleBeats(totals)).toEqual(["a", "d"]);
  });
  it("excludes pauses, buffering and forward/backward seeks", () => {
    expect(playbackDelta(1, 1, true)).toBe(1);
    expect(playbackDelta(1, 1, false)).toBe(0);
    expect(playbackDelta(1, 0, true)).toBe(0);
    expect(playbackDelta(1, 45, true)).toBe(0);
    expect(playbackDelta(1, -20, true)).toBe(0);
  });
  it("rates all other participants including leavers, never self or Simon", () => {
    expect(otherFreestylers(["me", "friend", "leaver", "friend", "Simon"], "me", "Simon")).toEqual(["friend", "leaver"]);
  });
});