import { describe, expect, it } from "vitest";
import { BACK_EDGE_PX, completedSwipe } from "./app-swipes";

describe("app swipes", () => {
  it("changes to the next beat only with a deliberate left swipe", () => {
    expect(completedSwipe("next", { x: 230, y: 600 }, { x: 100, y: 605 })).toBe(true);
    expect(completedSwipe("next", { x: 100, y: 600 }, { x: 230, y: 605 })).toBe(false);
    expect(completedSwipe("next", { x: 230, y: 600 }, { x: 205, y: 605 })).toBe(false);
  });
  it("goes back with the confirmed standard left-edge to right direction", () => {
    expect(BACK_EDGE_PX).toBeLessThanOrEqual(32);
    expect(completedSwipe("back", { x: 8, y: 200 }, { x: 145, y: 208 })).toBe(true);
    expect(completedSwipe("back", { x: 145, y: 200 }, { x: 8, y: 208 })).toBe(false);
  });
  it("does not interpret vertical or diagonal scrolling as either action", () => {
    for (const kind of ["back", "next"] as const) {
      expect(completedSwipe(kind, { x: 8, y: 200 }, { x: 100, y: 360 })).toBe(false);
      expect(completedSwipe(kind, { x: 180, y: 200 }, { x: 88, y: 360 })).toBe(false);
    }
  });
});