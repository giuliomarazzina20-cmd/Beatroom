import { describe, expect, it } from "vitest";
import { addRecentSearch, catalogGenres, RECENT_SEARCH_LIMIT } from "./recent-searches";

describe("recent beat searches", () => {
  it("puts the newest search first", () => {
    expect(addRecentSearch(["opinel"], "stesweet")).toEqual(["stesweet", "opinel"]);
  });

  it("moves a reused search to the top, ignoring capitalization and surrounding spaces", () => {
    expect(addRecentSearch(["opinel", "stesweet", "trap"], "  STESWEET ")).toEqual(["STESWEET", "opinel", "trap"]);
  });

  it("ignores empty searches", () => {
    expect(addRecentSearch(["opinel"], "   ")).toEqual(["opinel"]);
  });

  it("keeps the 10 most recent unique terms", () => {
    let list: string[] = [];
    for (let i = 1; i <= 12; i++) list = addRecentSearch(list, `term ${i}`);
    expect(RECENT_SEARCH_LIMIT).toBe(10);
    expect(list).toHaveLength(10);
    expect(list[0]).toBe("term 12");
    expect(list[9]).toBe("term 3");
  });
});

describe("catalog genres", () => {
  it("lists each genre once, known ones in the usual order, then the rest", () => {
    expect(catalogGenres(["Drill, Trap", "Trap", "Hyperpop"], ["Trap", "Drill", "Lo-Fi"])).toEqual(["Trap", "Drill", "Hyperpop"]);
  });
});
