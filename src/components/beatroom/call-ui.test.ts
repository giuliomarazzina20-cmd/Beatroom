import { describe, expect, it } from "vitest";
import { CALL_REVEAL_MS, callLibrary, createCallActionLock } from "./call-ui";

describe("complete call library", () => {
  const beats = Array.from({ length: 1000 }, (_, i) => ({ id: `db:${i}` }));
  it("shows every published beat without the old eight-beat cap", () => {
    expect(callLibrary(beats, new Set(), false)).toEqual(beats);
    expect(callLibrary(beats, new Set(), false)).toHaveLength(1000);
  });
  it("shows all and only personally saved beats including those beyond the first eight", () => {
    expect(callLibrary(beats, new Set(["db:2", "db:15", "db:999", "deleted"]), true)).toEqual([beats[2], beats[15], beats[999]]);
  });
});

describe("call interaction timing", () => {
  it("hides secondary actions after seven seconds", () => {
    expect(CALL_REVEAL_MS).toBe(7000);
  });
  it("starts only one recording until its action completes", () => {
    const lock = createCallActionLock();
    expect(lock.acquire("record")).toBe(true);
    expect(lock.acquire("record")).toBe(false);
    lock.release("record");
    expect(lock.acquire("record")).toBe(true);
  });
  it("locks each invite independently and allows retry after completion", () => {
    const lock = createCallActionLock();
    expect(lock.acquire("invite:buddy")).toBe(true);
    expect(lock.acquire("invite:buddy")).toBe(false);
    expect(lock.acquire("invite:other")).toBe(true);
    lock.release("invite:buddy");
    expect(lock.acquire("invite:buddy")).toBe(true);
  });
  it("prevents duplicate next-beat actions without locking other controls", () => {
    const lock = createCallActionLock();
    expect(lock.acquire("next")).toBe(true);
    expect(lock.acquire("next")).toBe(false);
    expect(lock.acquire("request")).toBe(true);
    expect(lock.acquire("request")).toBe(false);
    lock.release("next");
    expect(lock.acquire("next")).toBe(true);
  });
});
import { moveItem, pickNext } from "./call-ui";
describe("beat queue", () => {
  it("dragging Beat D above Beat B gives A, D, B, C", () => {
    expect(moveItem(["A", "B", "C", "D"], 3, 1)).toEqual(["A", "D", "B", "C"]);
  });
  it("shuffle off plays the queue head next and consumes it", () => {
    expect(pickNext({ queue: ["A", "B", "C"], shuffle: false, current: "X", pool: ["X", "Y"] })).toEqual({ beat: "A", queue: ["B", "C"] });
  });
  it("shuffle on picks a random beat, never the current one, and keeps the queue intact", () => {
    for (let i = 0; i < 20; i++) {
      const r = pickNext({ queue: ["A", "B", "C"], shuffle: true, current: "X", pool: ["X", "Y", "Z"], rand: () => i / 20 })!;
      expect(r.beat).not.toBe("X");
      expect(r.queue).toEqual(["A", "B", "C"]);
    }
  });
  it("after shuffle is turned off the next beat is Beat A again", () => {
    pickNext({ queue: ["A", "B", "C"], shuffle: true, current: "X", pool: ["X", "Y"] });
    expect(pickNext({ queue: ["A", "B", "C"], shuffle: false, current: "Y", pool: ["X", "Y"] })!.beat).toBe("A");
  });
});

import { exploreSections } from "./call-ui";
describe("call Explore sections", () => {
  const beats = [
    { id: "a", genre: "Trap", producer: "p1" },
    { id: "b", genre: "Drill, Phonk", producer: "p2" },
    { id: "c", genre: "Lo-Fi", producer: "p3", plays: 900 },
  ];
  it("puts beats matching my genres first", () => {
    expect(exploreSections(beats, { genres: ["Drill"], saved: new Set(), order: ["Trap", "Drill"] }).suggested[0]!.id).toBe("b");
  });
  it("falls back to real available beats when there is no preference data", () => {
    expect(exploreSections(beats, { genres: [], saved: new Set(), order: [] }).suggested.map((b) => b.id)).toEqual(["c", "a", "b"]);
  });
  it("hides empty genres and lists only beats tagged with each genre", () => {
    const c = exploreSections(beats, { genres: [], saved: new Set(), order: ["Trap", "Jazz Rap", "Phonk"] }).categories;
    expect(c.map((x) => [x.genre, x.beats.map((b) => b.id)])).toEqual([["Trap", ["a"]], ["Phonk", ["b"]]]);
  });
});
