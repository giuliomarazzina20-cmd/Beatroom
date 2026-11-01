import { expect, it } from "vitest";
import { videoTrim } from "./solo-video";
it("trims camera preroll once and keeps video independent of manual voice timing", () => {
  expect(videoTrim({ trimStart: 3, trimEnd: 183.25, timingMs: 200, voice: .85, beat: .7 }, 2.5)).toEqual({ start: 5.5, end: 185.75 });
});