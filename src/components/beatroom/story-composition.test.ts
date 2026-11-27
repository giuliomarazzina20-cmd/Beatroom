import { describe, expect, test } from "vitest";
import { CAPTURE_MAX_SECONDS, PHOTO_STORY_DURATION, captureMime, compositionSchema, homeCameraSwipe, segmentBounds, STORY_STYLES } from "@/lib/story-composition";
describe("story creation rules", () => {
  test("capture automatically ends at 17 seconds", () => expect(CAPTURE_MAX_SECONDS).toBe(17));
  test("all eight requested styles are available", () => expect(STORY_STYLES).toEqual(["Classic", "Modern", "Typewriter", "Strong", "Neon", "Editorial", "Script", "Rounded"]));
  test("short beat never loops or invents samples", () => expect(segmentBounds(12, 60, 8)).toEqual({ start: 0, duration: 8 }));
  test("segment start stays within actual audio bounds", () => expect(segmentBounds(100, 5, 30)).toEqual({ start: 25, duration: 5 }));
  test("left swipe opens camera but vertical/right/slow gestures do not", () => { expect(homeCameraSwipe(-100, 10, 300)).toBe(true); expect(homeCameraSwipe(100, 10, 300)).toBe(false); expect(homeCameraSwipe(-100, 100, 300)).toBe(false); expect(homeCameraSwipe(-100, 10, 900)).toBe(false); });
  test("unsupported recording has no fake fallback", () => { expect(captureMime(() => false)).toBeNull(); expect(captureMime(m => m === "video/webm")).toBe("video/webm"); });
  test("persisted text positions are normalized and bounded", () => { expect(compositionSchema.safeParse({ overlays: [], beat: null }).success).toBe(true); expect(compositionSchema.safeParse({ overlays: [{ id: "00000000-0000-4000-8000-000000000001", text: "hello", style: "Classic", color: "light", background: false, align: "center", x: 2, y: .5, size: .06, rotation: 0 }], beat: null }).success).toBe(false); });
});
describe("17-second stories", () => {
  test("photo stories last 17 seconds", () => expect(PHOTO_STORY_DURATION).toBe(17));
  test("beat range never exceeds 17 seconds", () => expect(segmentBounds(0, 200, 180).duration).toBe(17));
});
