import { expect, it } from "vitest";
import { frameFit, mirrorsPreview, portraitCrop, videoTrim } from "./solo-video";
it("trims camera preroll once and keeps video independent of manual voice timing", () => {
  expect(videoTrim({ trimStart: 3, trimEnd: 183.25, timingMs: 200, voice: .85, beat: .7 }, 2.5)).toEqual({ start: 5.5, end: 185.75 });
});
it("voice timing never shifts camera footage or changes trim duration", () => {
  const edit = { trimStart: 3, trimEnd: 10, timingMs: 0, voice: .85, beat: .7 };
  for (const preroll of [-.2, 0, 2.5]) {
    const zero = videoTrim(edit, preroll);
    for (const timingMs of [-200, -3, 5, 200]) {
      expect(videoTrim({ ...edit, timingMs }, preroll)).toEqual(zero);
      expect(zero.end - zero.start).toBeCloseTo(7);
    }
  }
});
it("letterboxes instead of cutting when the camera format is far from 9:16", () => {
  expect(frameFit(720, 1280)).toBe("cover");
  expect(frameFit(480, 640)).toBe("cover");
  expect(frameFit(1280, 720)).toBe("contain");
  expect(frameFit(640, 480)).toBe("contain");
  expect(frameFit(0, 0)).toBe("cover");
});
it("mirrors only the front camera, using the requested one when the browser reports none", () => {
  expect(mirrorsPreview("user", "environment")).toBe(true);
  expect(mirrorsPreview("environment", "user")).toBe(false);
  expect(mirrorsPreview(undefined, "user")).toBe(true);
  expect(mirrorsPreview(undefined, "environment")).toBe(false);
});
it("crops saved video to the centered 9:16 frame shown while recording", () => {
  expect(portraitCrop(1280, 720)).toEqual({ left: 438, top: 1, width: 404, height: 718 });
  expect(portraitCrop(720, 1280)).toEqual({ left: 0, top: 0, width: 720, height: 1280 });
  expect(portraitCrop(480, 640)).toEqual({ left: 60, top: 0, width: 360, height: 640 });
});
