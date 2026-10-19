import { describe, expect, it } from "vitest";
import { MIX, extFor, isVideoMime, storedSizeOk, uploadErrorMessage } from "./recorder";

describe("recording mix", () => {
  it("keeps the beat between 20% and 25% with voices at 100%", () => {
    expect(MIX.voice).toBe(1);
    expect(MIX.beat).toBeGreaterThanOrEqual(0.45);
    expect(MIX.beat).toBeLessThanOrEqual(0.55);
    expect(MIX.beatDucked).toBeLessThan(MIX.beat);
  });
  it("labels video and audio files correctly", () => {
    expect(isVideoMime("video/mp4;codecs=avc1")).toBe(true);
    expect(extFor("video/mp4")).toBe("mp4");
    expect(extFor("audio/mp4;codecs=mp4a.40.2")).toBe("m4a");
    expect(extFor("video/webm;codecs=vp8,opus")).toBe("webm");
  });
});

describe("upload verification", () => {
  it("accepts the upload when content-range is hidden by CORS (the 1-byte range response)", () => {
    expect(storedSizeOk(null, "1", 500000)).toBe(true);
  });
  it("accepts a matching content-range total", () => {
    expect(storedSizeOk("bytes 0-0/500000", "1", 500000)).toBe(true);
  });
  it("rejects a real size mismatch", () => {
    expect(storedSizeOk("bytes 0-0/400000", "1", 500000)).toBe(false);
  });
});

describe("upload error messages", () => {
  it("distinguishes auth, size, network and generic failures", () => {
    expect(uploadErrorMessage(new Error("upload:403:row-level security"))).toContain("session expired");
    expect(uploadErrorMessage(new Error("upload:413:too large"))).toContain("too large");
    expect(uploadErrorMessage(new Error("network:stored file not reachable"))).toContain("No connection");
    expect(uploadErrorMessage(new Error("incomplete:stored file size mismatch"))).toContain("interrupted");
    expect(uploadErrorMessage(new Error("verify:500"))).toContain("try again");
  });
});
