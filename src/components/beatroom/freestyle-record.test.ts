import { describe, expect, it } from "vitest";
import { persistFreestyle, toSession, type FreestyleRecord } from "./freestyle-record";
const row: FreestyleRecord = { id: "take-1", user_id: "author", title: "First", participants: ["author", "friend"], participant_ids: ["author", "friend-id"], beat_key: "db:beat", secs: 15, visibility: "private", cover_url: null, preview_start: null, caption: "", hashtags: [], thumb_url: null, word_cues: null, audio_path: "author/final.mp3", audio_mime: "audio/mpeg" };
describe("Freestyle persistence", () => {
  it("Save is private and does not change an already public post to private", async () => {
    let stored: FreestyleRecord | null = null;
    const repo = { read: async () => stored, write: async (r: FreestyleRecord) => (stored = r) };
    expect((await persistFreestyle(row, repo)).visibility).toBe("private");
    expect((await persistFreestyle({ ...row, visibility: "public" }, repo)).visibility).toBe("public");
    expect((await persistFreestyle({ ...row, title: "Renamed" }, repo)).visibility).toBe("public");
  });
  it("a lost response and retry reuse one persistent post", async () => {
    let stored: FreestyleRecord | null = null, writes = 0;
    const repo = { read: async () => stored, write: async (r: FreestyleRecord) => { writes++; stored = r; throw new Error("timeout"); } };
    await persistFreestyle(row, repo); await persistFreestyle(row, repo);
    expect(writes).toBe(1);
  });
  it("never reports success without a matching persisted media version", async () => {
    await expect(persistFreestyle(row, { read: async () => null, write: async () => null })).rejects.toThrow("confirmed");
  });
  it("retains author, actual participants, stable ID and distinct take files", () => {
    const a = toSession(row), b = toSession({ ...row, id: "take-2", audio_path: "author/second.webm", audio_mime: "video/webm" });
    expect(a.ownerId).toBe("author"); expect(a.participantIds).toEqual(["author", "friend-id"]);
    expect(a.participants).toEqual(["author", "friend"]); expect(a.audioPath).not.toBe(b.audioPath); expect(b.mime).toBe("video/webm");
  });
});