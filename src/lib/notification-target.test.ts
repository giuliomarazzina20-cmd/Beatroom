import { describe, expect, it } from "vitest";
import { notificationGo, notificationTarget, parseNotificationGo } from "./notification-target";

describe("social notification destinations", () => {
  it("opens the sender's private chat", () => {
    const n = { type: "direct_message", actor_id: "sender-id", entity_id: "message-id" };
    expect(notificationTarget(n)).toEqual({ k: "chat", userId: "sender-id" });
    expect(parseNotificationGo(notificationGo(n))).toEqual({ k: "chat", userId: "sender-id" });
  });
  for (const type of ["freestyle_like", "freestyle_comment"]) {
    it(`${type} opens the author's selected post`, () => {
      const n = { type, actor_id: "visitor-id", entity_id: "author-id|solo:post-id" };
      expect(notificationTarget(n)).toEqual({ k: "post-feed", author: "author-id", postId: "solo:post-id" });
      expect(parseNotificationGo(notificationGo(n))).toEqual(notificationTarget(n));
    });
  }
  it("retains existing beat and invite links", () => {
    expect(parseNotificationGo("beat:db:beat-id")).toEqual({ k: "beat", id: "db:beat-id" });
    expect(parseNotificationGo("invite:invite-id")).toEqual({ k: "invite", id: "invite-id" });
  });
});