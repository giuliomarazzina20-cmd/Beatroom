import { describe, expect, it } from "vitest";
import { randomPartner, randomRoom, searchFailed } from "./random-match";

describe("Random matchmaking", () => {
  it("keeps a lone searcher waiting: nobody is ever assigned automatically", () => {
    expect(randomPartner([{ k: "ysj", at: 1 }], "ysj")).toBeNull();
    expect(randomPartner([], "ysj")).toBeNull();
    expect(randomPartner([{ k: "ysj", at: 1 }, { k: "ysj", at: 2 }], "ysj")).toBeNull();
  });
  it("pairs two distinct searchers with each other, in the same room", () => {
    const q = [{ k: "stesweet", at: 20 }, { k: "ysj", at: 10 }];
    const a = randomPartner(q, "ysj"), b = randomPartner(q, "stesweet");
    expect(a?.other.k).toBe("stesweet");
    expect(b?.other.k).toBe("ysj");
    expect(randomRoom(a!.mine, a!.other)).toBe(randomRoom(b!.mine, b!.other));
  });
  it("leaves the third searcher waiting until a fourth arrives", () => {
    const q = [{ k: "a", at: 1 }, { k: "b", at: 2 }, { k: "c", at: 3 }];
    expect(randomPartner(q, "c")).toBeNull();
    expect(randomPartner([...q, { k: "d", at: 4 }], "c")?.other.k).toBe("d");
  });
  it("ignores someone who is not searching (for example after Cancel)", () => {
    expect(randomPartner([{ k: "a", at: 1 }, { k: "b", at: 2 }], "gone")).toBeNull();
  });
  it("tells a failed search apart from one that is still running", () => {
    expect(searchFailed("CHANNEL_ERROR")).toBe(true);
    expect(searchFailed("TIMED_OUT")).toBe(true);
    expect(searchFailed("SUBSCRIBED")).toBe(false);
  });
});
