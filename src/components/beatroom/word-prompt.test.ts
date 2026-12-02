import { describe, expect, it } from "vitest";
import { callWord, callWordCenter, clampWordCenter, isWordDrag, wordGroupAt, WORD_DRAG_PX } from "./word-prompt";

describe("word prompt rules", () => {
  it("treats small movement as a tap and larger movement as a drag", () => {
    expect(isWordDrag(2, 2)).toBe(false);
    expect(isWordDrag(WORD_DRAG_PX, 0)).toBe(false);
    expect(isWordDrag(WORD_DRAG_PX + 1, 0)).toBe(true);
    expect(isWordDrag(0, -20)).toBe(true);
  });
  it("keeps the whole word inside the video area, shifting only as needed", () => {
    const area = { w: 390, h: 844 };
    expect(clampWordCenter({ x: 200, y: 300 }, { w: 120, h: 40 }, area)).toEqual({ x: 200, y: 300 });
    expect(clampWordCenter({ x: 380, y: 10 }, { w: 120, h: 40 }, area)).toEqual({ x: 330, y: 20 });
    // A wider later word at the same spot moves inward just enough.
    expect(clampWordCenter({ x: 330, y: 20 }, { w: 200, h: 40 }, area)).toEqual({ x: 290, y: 20 });
    expect(clampWordCenter({ x: -50, y: 900 }, { w: 120, h: 40 }, area)).toEqual({ x: 60, y: 824 });
    expect(clampWordCenter({ x: 10, y: 10 }, { w: 500, h: 40 }, area).x).toBe(195);
  });
  it("starts calls centred at 67% of the video height", () => {
    expect(callWordCenter({ w: 400, h: 800 })).toEqual({ x: 200, y: 536 });
  });
  it("changes the call word every 4 bars and gives every participant the same word", () => {
    expect(wordGroupAt(0, 90)).toBe(0);
    expect(wordGroupAt(10.6, 90)).toBe(0);
    expect(wordGroupAt(10.7, 90)).toBe(1);
    expect(wordGroupAt(5, 0)).toBe(0);
    expect(callWord("db:abc", 3)).toBe(callWord("db:abc", 3));
    for (let g = 0; g < 60; g++) expect(callWord("db:abc", g + 1)).not.toBe(callWord("db:abc", g));
    expect(new Set(Array.from({ length: 24 }, (_, g) => callWord("db:abc", g))).size).toBe(24);
  });
});
