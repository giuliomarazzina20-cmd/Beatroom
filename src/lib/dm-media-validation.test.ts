import { expect, test } from "vitest";
import { checkMediaSize, identifyMedia } from "./dm-media-validation";
test("reject empty and oversized attachments; retain existing 200 MB storage ceiling", () => {
  expect(() => checkMediaSize(0)).toThrow();
  expect(() => checkMediaSize(209715201)).toThrow();
  expect(() => checkMediaSize(209715200)).not.toThrow();
});
test("one photo type must agree with contents, extension and declared MIME", () => {
  const jpeg = new Uint8Array([255, 216, 255, 224]);
  expect(identifyMedia(jpeg, "camera.JPG", "").kind).toBe("photo");
  expect(() => identifyMedia(jpeg, "camera.png", "image/png")).toThrow();
  expect(() => identifyMedia(jpeg, "camera.jpg", "video/mp4")).toThrow();
  expect(() => identifyMedia(new Uint8Array([1, 2]), "camera.jpg", "image/jpeg")).toThrow();
});
test("HEIC is rejected rather than relabelled or converted", () => {
  const bytes = new TextEncoder().encode("0000ftypheic0000");
  expect(() => identifyMedia(bytes, "camera.heic", "image/heic")).toThrow();
});
test("supported video containers retain their actual MIME", () => {
  expect(identifyMedia(new TextEncoder().encode("0000ftypqt  0000"), "clip.mov", "video/quicktime").mime).toBe("video/quicktime");
  expect(identifyMedia(new TextEncoder().encode("0000ftypisom0000"), "clip.mp4", "video/mp4").kind).toBe("video");
});
import { describe, it } from "vitest";
describe("voice messages", () => {
  const webm = new Uint8Array([26, 69, 223, 163, ...Array.from("....webm").map((c) => c.charCodeAt(0))]);
  it("accepts recorded audio/webm as a voice message", () => {
    expect(identifyMedia(webm, "voice.webm", "audio/webm")).toEqual({ kind: "voice", mime: "audio/webm", ext: "webm" });
  });
  it("rejects audio declared with a mismatched extension", () => {
    expect(() => identifyMedia(webm, "voice.m4a", "audio/webm")).toThrow();
  });
});
