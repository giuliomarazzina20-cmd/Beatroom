import { describe, expect, test } from "vitest";
import { classifyGesture, firstStory, nextStory, storyRemaining, STORY_PHOTO_SECONDS, type Story } from "./stories";
const item = (id: string, seen = false): Story => ({ id, seen, owner_id: "owner", published_at: "2026-11-21T09:00:00Z", expires_at: "2026-11-22T09:00:00Z", kind: "photo", mime: "image/jpeg", liked: false });
describe("story navigation rules", () => {
  test("opens the first unseen; all seen opens oldest", () => {
    expect(firstStory([item("old",true),item("new")])).toBe("new");
    expect(firstStory([item("old",true),item("new",true)])).toBe("old");
  });
  test("direct unavailable ID never substitutes another story", () => { expect(firstStory([item("other")],"missing")).toBeNull(); });
  test("navigation remains keyed to identity after an insertion", () => { expect(nextStory([item("inserted"),item("current"),item("next")],"current",1)).toBe("next"); });
  test("server expiry is exclusive and cannot be renewed by a client wall clock", () => {
    expect(storyRemaining("2026-11-22T09:00:00Z","2026-11-21T09:00:00Z")).toBe(24*60*60*1000);
    expect(storyRemaining("2026-11-21T09:00:00Z","2026-11-21T09:00:00Z")).toBe(0);
  });
  test("photo playback uses five seconds after presentation", () => { expect(STORY_PHOTO_SECONDS).toBe(5); });
});
describe("story gestures", () => {
  test("drag down past threshold closes", () => expect(classifyGesture(5, 140, 300)).toBe("close"));
  test("swipe left goes to next user, right to previous", () => { expect(classifyGesture(-90, 10, 200)).toBe("next-user"); expect(classifyGesture(90, 10, 200)).toBe("prev-user"); });
  test("quick still press is a tap; a long press is not", () => { expect(classifyGesture(2, 2, 120)).toBe("tap"); expect(classifyGesture(2, 2, 600)).toBe("none"); });
});
