import { test, expect, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
const { cleanComment, applyLike, COMMENT_MAX } = await import("./post-interactions");
test("empty or whitespace comments are rejected", () => { expect(cleanComment("   \n ")).toBeNull(); expect(cleanComment(" hi ")).toBe("hi"); });
test("comments over 1000 chars are rejected", () => { expect(COMMENT_MAX).toBe(1000); expect(cleanComment("a".repeat(1001))).toBeNull(); });
test("like count never double-increments or goes negative", () => {
  expect(applyLike({ likes: 3, comments: 0, liked: true }, true).likes).toBe(3);
  expect(applyLike({ likes: 0, comments: 0, liked: true }, false).likes).toBe(0);
  expect(applyLike({ likes: 3, comments: 0, liked: false }, true)).toEqual({ likes: 4, comments: 0, liked: true });
});
