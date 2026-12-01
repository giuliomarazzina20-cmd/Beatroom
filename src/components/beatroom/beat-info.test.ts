import { describe, expect, it } from "vitest";
import { beatInfoRows, dismissesSheet, ratingLabel } from "./beat-info";

describe("beat info panel", () => {
  it("lists BPM, Duration and Genre in order from the beat", () => {
    expect(beatInfoRows({ bpm: 90, duration: "2:24", genre: "Boom Bap" })).toEqual([
      { label: "BPM", value: "90" }, { label: "Duration", value: "2:24" }, { label: "Genre", value: "Boom Bap" },
    ]);
  });
  it("omits a row whose data is missing", () => {
    expect(beatInfoRows({ bpm: 0, duration: "2:24", genre: "" })).toEqual([{ label: "Duration", value: "2:24" }]);
    expect(beatInfoRows({ bpm: 120, duration: "0:00", genre: " " })).toEqual([{ label: "BPM", value: "120" }]);
  });
  it("shows the real average only when the beat has ratings", () => {
    expect(ratingLabel({ avg: 4.75, count: 4 })).toBe("4.8");
    expect(ratingLabel({ avg: 0, count: 0 })).toBeNull();
  });
  it("closes only on a clear downward drag", () => {
    expect(dismissesSheet(120)).toBe(true);
    expect(dismissesSheet(30)).toBe(false);
    expect(dismissesSheet(-200)).toBe(false);
  });
});
