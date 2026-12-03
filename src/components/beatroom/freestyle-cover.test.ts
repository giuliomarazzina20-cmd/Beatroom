import { describe, expect, it } from "vitest";
import { COVER_MAX_CHARS, coverFileError, resolveCover, shownCover, validCover } from "./freestyle-cover";

const img = "data:image/jpeg;base64,AAAA";
describe("freestyle cover", () => {
  it("shows the profile photo by default and the custom image once chosen", () => {
    expect(shownCover(null, "profile.jpg")).toBe("profile.jpg");
    expect(shownCover(undefined, null)).toBeNull();
    expect(shownCover(img, "profile.jpg")).toBe(img);
  });
  it("keeps the default cover save free of any image, and restores the default explicitly", () => {
    expect(resolveCover(null, null)).toBeNull();
    expect(resolveCover(null, img)).toBeNull();
    expect(resolveCover(img, null)).toBe(img);
  });
  it("keeps a stored cover when a save doesn't mention the cover", () => {
    expect(resolveCover(undefined, img)).toBe(img);
    expect(resolveCover(undefined, null)).toBeNull();
  });
  it("accepts only small embedded images as covers", () => {
    expect(validCover(img)).toBe(true);
    expect(validCover("data:image/webp;base64,AAAA")).toBe(true);
    expect(validCover("https://example.com/a.jpg")).toBe(false);
    expect(validCover("data:text/html;base64,AAAA")).toBe(false);
    expect(validCover("data:image/svg+xml;base64,AAAA")).toBe(false);
    expect(validCover(img + "A".repeat(COVER_MAX_CHARS))).toBe(false);
    expect(resolveCover("https://example.com/a.jpg", img)).toBeNull();
  });
  it("rejects files that are not usable images before reading them", () => {
    expect(coverFileError({ type: "image/png", size: 1000 })).toBeNull();
    expect(coverFileError({ type: "", size: 1000 })).toBeNull();
    expect(coverFileError({ type: "video/mp4", size: 1000 })).toBe("Choose an image file.");
    expect(coverFileError({ type: "image/png", size: 0 })).not.toBeNull();
    expect(coverFileError({ type: "image/png", size: 30 * 1024 * 1024 })).toBe("That image is too large.");
  });
});
