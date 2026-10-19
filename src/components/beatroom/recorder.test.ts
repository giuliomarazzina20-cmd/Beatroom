import { describe, expect, it } from "vitest";
import { MIX, extFor, isVideoMime, storedSizeOk, uploadErrorMessage } from "./recorder";

describe("recording mix", () => {
  it("keeps the beat between 20% and 25% with voices at 100%", () => {
    expect(MIX.voice).toBe(1);
    expect(MIX.beat).toBeGreaterThanOrEqual(0.2);
    expect(MIX.beat).toBeLessThanOrEqual(0.25);
    expect(MIX.beatDucked).toBeLessThan(MIX.beat);
  });
  it("labels video and audio files correctly", () => {
    expect(isVideoMime("video/mp4;codecs=avc1")).toBe(true);
    expect(extFor("video/mp4")).toBe("mp4");
    expect(extFor("audio/mp4;codecs=mp4a.40.2")).toBe("m4a");
    expect(extFor("video/webm;codecs=vp8,opus")).toBe("webm");
  });
});
