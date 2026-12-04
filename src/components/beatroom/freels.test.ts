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

import { CAPTION_MAX, captionHashtags, captionParts, cleanCaption, freelFrames, freelThumb, tapZone, videoBox, wordLine } from "./freels";

describe("Freel caption and hashtags", () => {
  it("is optional: an empty caption stays empty and stores no hashtags", () => {
    expect(cleanCaption("   ")).toBe(""); expect(cleanCaption(undefined)).toBe(""); expect(captionHashtags("")).toEqual([]);
  });
  it("keeps the text, limited to the maximum length", () => {
    expect(cleanCaption("  Primo take\n\n\n\ncon #Trap  ")).toBe("Primo take\n\ncon #Trap");
    expect([...cleanCaption("a".repeat(CAPTION_MAX + 40))].length).toBe(CAPTION_MAX);
  });
  it("reads the hashtags written in the caption, each once", () => {
    expect(captionHashtags("Notte a #Milano con #freestyle e #milano, #città_vecchia!")).toEqual(["Milano", "freestyle", "città_vecchia"]);
    expect(captionParts("ciao #rap ok")).toEqual([{ text: "ciao ", tag: false }, { text: "#rap", tag: true }, { text: " ok", tag: false }]);
  });
});

describe("Freel thumbnail", () => {
  it("keeps the exact selected still frame instead of the generated thumbnail or a loop", () => {
    const previewStart = resolvePreviewStart(null, 12);
    expect(previewStart).toBeNull();
    expect(freelThumb({ cover: "SELECTED_FRAME@7", thumb: "DEFAULT_FRAME@0", previewStart })).toBe("SELECTED_FRAME@7");
  });
  it("uses the author's image, or the first frame of the chosen interval for a video preview", () => {
    expect(freelThumb({ cover: "IMG", thumb: "FRAME", previewStart: null })).toBe("IMG");
    expect(freelThumb({ cover: "IMG", thumb: "FRAME@18", previewStart: 18 })).toBe("FRAME@18");
    expect(freelThumb({ cover: null, thumb: "FRAME", previewStart: null })).toBe("FRAME");
    expect(freelThumb({ cover: "IMG", thumb: null, previewStart: 18 })).toBe("IMG");
    expect(freelThumb({})).toBeNull();
  });
});

describe("Freel duet taps", () => {
  it("splits a duet into top 0–40%, centre 40–60% and bottom 60–100%", () => {
    expect(tapZone(0, 2)).toEqual({ kind: "frame", index: 0 });
    expect(tapZone(0.39, 2)).toEqual({ kind: "frame", index: 0 });
    expect(tapZone(0.4, 2)).toEqual({ kind: "toggle" });
    expect(tapZone(0.5, 2)).toEqual({ kind: "toggle" });
    expect(tapZone(0.6, 2)).toEqual({ kind: "toggle" });
    expect(tapZone(0.61, 2)).toEqual({ kind: "frame", index: 1 });
    expect(tapZone(1, 2)).toEqual({ kind: "frame", index: 1 });
  });
  it("only pauses or resumes on a single-person video", () => {
    expect(tapZone(0.1, 1)).toEqual({ kind: "toggle" }); expect(tapZone(0.9, 1)).toEqual({ kind: "toggle" });
    expect(freelFrames(0)).toBe(1); expect(freelFrames(2)).toBe(2); expect(freelFrames(5)).toBe(3);
  });
  it("measures zones on the real picture and centres the words on the dividing line", () => {
    expect(videoBox({ w: 400, h: 800 }, { w: 720, h: 1280 }, "cover")).toEqual({ x: 0, y: 0, w: 400, h: 800 });
    const box = videoBox({ w: 400, h: 800 }, { w: 1280, h: 720 }, "contain");
    expect(box.w).toBe(400); expect(box.h).toBeCloseTo(225); expect(box.y).toBeCloseTo(287.5);
    expect(wordLine(2)).toBe(0.5);
  });
});
