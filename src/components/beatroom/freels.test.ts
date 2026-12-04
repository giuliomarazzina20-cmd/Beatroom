import { describe, expect, it } from "vitest";
import { clampPreviewStart, freelAfterShowcase, orderFreels, overscrollOpens, previewWindow, resolvePreviewStart, settlePage, showcaseCardWidth, SHOWCASE_MAX } from "./freels";

describe("Freels showcase", () => {
  it("shows one full card and half of the next on small and large phones", () => {
    for (const vw of [320, 375, 390, 430]) {
      const w = showcaseCardWidth(vw);
      const secondVisible = vw - 20 - w - 12;
      expect(secondVisible / w).toBeCloseTo(0.5, 5);
    }
  });
  it("opens the 11th Freel after the showcase, or the last card when nothing follows", () => {
    const ids = Array.from({ length: 14 }, (_, i) => `f${i + 1}`);
    expect(SHOWCASE_MAX).toBe(10);
    expect(freelAfterShowcase(ids)).toBe("f11");
    expect(freelAfterShowcase(ids.slice(0, 10))).toBe("f10");
    expect(freelAfterShowcase(ids.slice(0, 3))).toBe("f3");
    expect(freelAfterShowcase([])).toBeNull();
  });
  it("opens only on a new leftward drag from a resting end, never on inertia", () => {
    expect(overscrollOpens({ atEnd: true, restedMs: 400, dx: -90, dy: 5 })).toBe(true);
    expect(overscrollOpens({ atEnd: true, restedMs: 40, dx: -90, dy: 5 })).toBe(false);
    expect(overscrollOpens({ atEnd: false, restedMs: 400, dx: -90, dy: 5 })).toBe(false);
    expect(overscrollOpens({ atEnd: true, restedMs: 400, dx: -30, dy: 0 })).toBe(false);
    expect(overscrollOpens({ atEnd: true, restedMs: 400, dx: 90, dy: 0 })).toBe(false);
    expect(overscrollOpens({ atEnd: true, restedMs: 400, dx: -80, dy: -120 })).toBe(false);
  });
});

describe("Freel preview loop", () => {
  it("loops 10 seconds from the chosen start, limited to the real length", () => {
    expect(previewWindow(12, 60)).toEqual({ from: 12, to: 22 });
    expect(previewWindow(55, 60)).toEqual({ from: 50, to: 60 });
    expect(previewWindow(-3, 60)).toEqual({ from: 0, to: 10 });
  });
  it("uses the whole video when it is shorter than 10 seconds", () => {
    expect(previewWindow(4, 7)).toEqual({ from: 0, to: 7 });
    expect(clampPreviewStart(4, 7)).toBe(0);
  });
  it("keeps 'no video preview' as null and keeps the stored choice when unspecified", () => {
    expect(clampPreviewStart(null, 60)).toBeNull();
    expect(clampPreviewStart(58, 60)).toBe(50);
    expect(resolvePreviewStart(undefined, 8)).toBe(8);
    expect(resolvePreviewStart(null, 8)).toBeNull();
    expect(resolvePreviewStart(3, null)).toBe(3);
  });
});

describe("Freels player", () => {
  it("moves by exactly one Freel per completed gesture and returns on a short drag", () => {
    expect(settlePage(-300, -1, 800, true, true)).toBe(1);
    expect(settlePage(300, 1, 800, true, true)).toBe(-1);
    expect(settlePage(-60, -0.1, 800, true, true)).toBe(0);
    expect(settlePage(-60, -0.9, 800, true, true)).toBe(1);
    expect(settlePage(-700, -3, 800, true, true)).toBe(1);
  });
  it("stays on the first and last Freel", () => {
    expect(settlePage(300, 1, 800, false, true)).toBe(0);
    expect(settlePage(-300, -1, 800, true, false)).toBe(0);
  });
  it("keeps the showcase order, with a Freel opened from a message first and never duplicated", () => {
    const feed = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(orderFreels(feed, null).map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(orderFreels(feed, { id: "z" }).map((x) => x.id)).toEqual(["z", "a", "b", "c"]);
    expect(orderFreels(feed, { id: "b" }).map((x) => x.id)).toEqual(["b", "a", "c"]);
  });
});
