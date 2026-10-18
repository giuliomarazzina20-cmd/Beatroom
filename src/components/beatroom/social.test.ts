/// <reference types="bun" />
import { test, expect, mock } from "bun:test";
mock.module("@/integrations/supabase/client", () => ({ supabase: {} }));
const { countsFor } = await import("./social");

test("relationship counts deduplicate users and Buddy stays mutual follow", () => {
  const rows = [{ follower_id: "one", following_id: "two" }, { follower_id: "one", following_id: "two" }, { follower_id: "two", following_id: "one" }, { follower_id: "three", following_id: "one" }];
  expect(countsFor("one", rows)).toEqual({ followers: ["two", "three"], following: ["two"], buddies: ["two"] });
  expect(countsFor("one", rows.filter((r) => r.follower_id !== "one")).buddies).toEqual([]);
});