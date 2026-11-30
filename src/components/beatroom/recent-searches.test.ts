import { describe, expect, it } from "vitest";
import { addRecentBeat, catalogGenres, RECENT_BEAT_LIMIT } from "./recent-searches";

describe("recently selected beats", () => {
  it("puts the newest beat first", () => {
    expect(addRecentBeat(["db:a"], "db:b")).toEqual(["db:b", "db:a"]);
  });

  it("moves a beat selected again to the top without duplicating it", () => {
    expect(addRecentBeat(["db:a", "db:b", "db:c"], "db:b")).toEqual(["db:b", "db:a", "db:c"]);
  });

  it("keeps the 25 most recent unique beats", () => {
    let list: string[] = [];
    for (let i = 1; i <= 26; i++) list = addRecentBeat(list, `db:${i}`);
    expect(RECENT_BEAT_LIMIT).toBe(25);
    expect(list).toHaveLength(25);
    expect(list[0]).toBe("db:26");
    expect(list[24]).toBe("db:2");
  });
});

describe("catalog genres", () => {
  it("lists each genre once, known ones in the usual order, then the rest", () => {
    expect(catalogGenres(["Drill, Trap", "Trap", "Hyperpop"], ["Trap", "Drill", "Lo-Fi"])).toEqual(["Trap", "Drill", "Hyperpop"]);
  });
});
