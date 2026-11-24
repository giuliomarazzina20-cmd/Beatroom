import { test, expect, vi, describe, it } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
const { cleanDm, mergeDm, DM_MAX } = await import("./dm");
const m = (id: string, seq: number) => ({ id, seq, conversation_id: "c", sender_id: "u", kind: "text", body: id, created_at: "" });
test("empty, whitespace and over-2000 messages are rejected", () => {
  expect(DM_MAX).toBe(2000); expect(cleanDm("  \n")).toBeNull(); expect(cleanDm("a".repeat(2001))).toBeNull(); expect(cleanDm("hi\n🔥")).toBe("hi\n🔥");
});
test("merging pages, realtime and send results never duplicates and keeps server order", () => {
  expect(mergeDm([m("b", 2), m("a", 1)], [m("b", 2), m("c", 3)]).map((x) => x.id)).toEqual(["a", "b", "c"]);
});

const { matchesSearch, previewLabel } = await import("./dm");
describe("inbox labels and search", () => {
  it("describes photos and voice messages", () => {
    expect(previewLabel("Photo", false)).toBe("Sent a photo");
    expect(previewLabel("Voice message", true)).toBe("You sent a voice message");
    expect(previewLabel("Replied to your story: hey", false)).toBe("Replied to your story");
  });
  it("finds chats by name or @username", () => {
    expect(matchesSearch("@Giu", "Giulia", "giuliets_17")).toBe(true);
    expect(matchesSearch("marco", "Giulia", "giuliets_17")).toBe(false);
  });
});
