import { describe, expect, it } from "vitest";
import { addWordCue, parseWordCues, soloWordCues, wordAt } from "./word-prompt";

describe("Words replayed in a published Freel", () => {
  it("keeps the words really shown, in order, at the moments they appeared", () => {
    let cues = addWordCue([], 0, "VETRINA");
    cues = addWordCue(cues, 3.2, "VETRINA");
    cues = addWordCue(cues, 10.667, "TRENO");
    cues = addWordCue(cues, 21.3, "LUNA");
    expect(cues).toEqual([{ t: 0, w: "VETRINA" }, { t: 10.67, w: "TRENO" }, { t: 21.3, w: "LUNA" }]);
    expect(wordAt(cues, 0)).toBe("VETRINA"); expect(wordAt(cues, 10.6)).toBe("VETRINA");
    expect(wordAt(cues, 12)).toBe("TRENO"); expect(wordAt(cues, 500)).toBe("LUNA");
  });
  it("shows nothing when words were off", () => {
    expect(wordAt(null, 5)).toBeNull(); expect(soloWordCues([], 90, 0, 60)).toEqual([]); expect(parseWordCues(null)).toBeNull();
  });
  it("times solo words every 4 bars and follows the trimmed start of the saved video", () => {
    // 120 BPM: 4 bars = 8 seconds.
    expect(soloWordCues(["A", "B", "C", "D"], 120, 0, 20)).toEqual([{ t: 0, w: "A" }, { t: 8, w: "B" }, { t: 16, w: "C" }]);
    expect(soloWordCues(["A", "B", "C", "D"], 120, 10, 20)).toEqual([{ t: 0, w: "B" }, { t: 6, w: "C" }, { t: 14, w: "D" }]);
  });
  it("ignores malformed stored entries", () => {
    expect(parseWordCues([{ t: 4, w: "B" }, { t: "x", w: "C" }, { t: 0, w: "A" }, 7])).toEqual([{ t: 0, w: "A" }, { t: 4, w: "B" }]);
  });
});
