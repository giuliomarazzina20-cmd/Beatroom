import { describe, expect, it } from "vitest";
import { searchMatches } from "./search-match";

describe("case-insensitive search", () => {
  it("matches people regardless of uppercase or lowercase", () => {
    for (const query of ["west", "WEST", "WeSt", "@WEST"]) {
      expect(searchMatches(query, "West", "Giovanni")).toBe(true);
    }
    expect(searchMatches("fulafour", "West", "Giovanni")).toBe(false);
  });

  it("matches beat titles, producers and genres regardless of case", () => {
    for (const query of ["pieno", "PIENO", "stEsWeEt", "TRAP"]) {
      expect(searchMatches(query, "PIENO DI SNEAKERS", "stesweet", "Trap")).toBe(true);
    }
    expect(searchMatches("opinel", "PIENO DI SNEAKERS", "stesweet", "Trap")).toBe(false);
  });
});