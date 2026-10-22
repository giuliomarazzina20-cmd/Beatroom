import { describe, expect, it } from "vitest";
import { exportFormat, recordingFilename } from "./recording-export";

describe("individual mixed audio exports", () => {
  it("reuses AAC M4A and MP3 without relabeling WebM or video", () => {
    expect(exportFormat("audio/mp4;codecs=mp4a.40.2", "take.m4a")).toEqual({ mime: "audio/mp4", ext: "m4a", reuse: true });
    expect(exportFormat("audio/mpeg", "take.mp3").reuse).toBe(true);
    expect(exportFormat("audio/webm;codecs=opus", "take.webm")).toEqual({ mime: "audio/mpeg", ext: "mp3", reuse: false });
    expect(exportFormat("video/mp4", "take.mp4").reuse).toBe(false);
    expect(exportFormat("audio/mp4;codecs=opus", "take.m4a").reuse).toBe(false);
  });
  it("sanitizes individual recording names with the actual audio extension", () => {
    expect(recordingFilename("Freestyle with Giulio", "m4a")).toBe("Beatroom_Freestyle_with_Giulio.m4a");
    expect(recordingFilename(' /my:take\\?*<>|" ', "mp3")).toBe("Beatroom_my_take.mp3");
    expect(recordingFilename("...", "mp3")).toBe("Beatroom_Freestyle.mp3");
  });
});