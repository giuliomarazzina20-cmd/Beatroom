import { describe, expect, it } from "vitest";
import { checkStoryMedia } from "./story-limits";

describe("story media limits", () => {
  it("rejects empty files", () => expect(() => checkStoryMedia("photo", 0, null)).toThrow(/empty/));
  it("allows a 20 MB photo and rejects larger", () => {
    expect(() => checkStoryMedia("photo", 20 * 1024 * 1024, null)).not.toThrow();
    expect(() => checkStoryMedia("photo", 20 * 1024 * 1024 + 1, null)).toThrow(/20 MB/);
  });
  it("rejects videos over 100 MB", () => expect(() => checkStoryMedia("video", 100 * 1024 * 1024 + 1, 10)).toThrow(/100 MB/));
  it("rejects videos longer than 60 seconds instead of trimming", () => {
    expect(() => checkStoryMedia("video", 1000, 60)).not.toThrow();
    expect(() => checkStoryMedia("video", 1000, 61)).toThrow(/60 seconds/);
  });
  it("rejects non photo/video kinds", () => expect(() => checkStoryMedia("voice", 1000, 3)).toThrow());
});
