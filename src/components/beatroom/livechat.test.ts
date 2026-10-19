import { describe, it, expect } from "vitest";
import { chatTtl, chatCap, isEmojiOnly } from "./livechat";
describe("live chat timing", () => {
  it("emoji vanish faster than comments", () => { expect(chatTtl(true, 0)).toBeLessThan(chatTtl(false, 20)); });
  it("busy chat shortens comment life and shows fewer", () => { expect(chatTtl(false, 10)).toBeLessThan(chatTtl(false, 1)); expect(chatCap(12)).toBeLessThan(chatCap(1)); });
  it("detects emoji-only", () => { expect(isEmojiOnly("🔥😂")).toBe(true); expect(isEmojiOnly("crazy 🔥")).toBe(false); });
});
