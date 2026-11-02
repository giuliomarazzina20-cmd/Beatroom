import { expect, it } from "vitest";
import { videoTrim } from "./solo-video";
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