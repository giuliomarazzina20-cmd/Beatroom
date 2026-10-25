import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { MAX_AUDIO_BYTES, validateAudio } from "./audio";

const file = (name: string, type: string, size = 1024) => ({ name, type, size }) as File;
describe("Producer audio file rules", () => {
  it.each(["", "application/octet-stream", "application/x-download", "audio/aac"])("accepts native provider MIME %s for MP3 and WAV", (mime) => {
    expect(validateAudio(file("beat.MP3", mime))).toEqual({ ok: true, mime: "audio/mpeg", ext: "mp3" });
    expect(validateAudio(file("beat.WAV", mime))).toEqual({ ok: true, mime: "audio/wav", ext: "wav" });
  });
  it("keeps the existing 200 MB limit including the exact boundary", () => {
    expect(MAX_AUDIO_BYTES).toBe(200 * 1024 * 1024);
    expect(validateAudio(file("beat.mp3", "", 200 * 1024 * 1024)).ok).toBe(true);
    expect(validateAudio(file("beat.wav", "", 200 * 1024 * 1024 + 1)).ok).toBe(false);
  });
  it("rejects other extensions even with an audio MIME", () => {
    expect(validateAudio(file("beat.m4a", "audio/mpeg")).ok).toBe(false);
    expect(validateAudio(file("beat.mp3.exe", "audio/mpeg")).ok).toBe(false);
  });
});