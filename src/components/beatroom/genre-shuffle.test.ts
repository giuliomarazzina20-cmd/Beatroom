import { describe, expect, it } from "vitest";
import { nextShuffled } from "./genre-shuffle";

describe("genre shuffle", () => {
  const trap = ["a", "b", "c", "d"];
  it("plays every beat of the genre once before repeating any", () => {
    const heard = new Set<string>(); let cur: string | null = null; const order: string[] = [];
    for (let i = 0; i < trap.length; i++) {
      const n = nextShuffled(trap, heard, cur);
      expect(n.restarted).toBe(false);
      cur = n.id; heard.add(cur!); order.push(cur!);
    }
    expect([...order].sort()).toEqual(trap);
  });
  it("only ever picks beats of that genre and never the current one", () => {
    for (let i = 0; i < 50; i++) {
      const n = nextShuffled(trap, new Set(["a"]), "a");
      expect(trap).toContain(n.id); expect(n.id).not.toBe("a");
    }
  });
  it("starts a new round when all beats were heard", () => {
    const n = nextShuffled(trap, new Set(trap), "d", () => 0);
    expect(n).toEqual({ id: "a", restarted: true });
  });
  it("handles a single-beat and an empty genre", () => {
    expect(nextShuffled(["a"], new Set(["a"]), "a").id).toBe("a");
    expect(nextShuffled([], new Set(), null).id).toBeNull();
  });
});
