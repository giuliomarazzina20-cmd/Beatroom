import { test, expect, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
const { countsFor } = await import("./social");

test("relationship counts deduplicate users and Buddy stays mutual follow", () => {
  const rows = [{ follower_id: "one", following_id: "two" }, { follower_id: "one", following_id: "two" }, { follower_id: "two", following_id: "one" }, { follower_id: "three", following_id: "one" }];
  expect(countsFor("one", rows)).toEqual({ followers: ["two", "three"], following: ["two"], buddies: ["two"] });
  expect(countsFor("one", rows.filter((r) => r.follower_id !== "one")).buddies).toEqual([]);
});
import { mergeBeatPages } from "./social";
describe("mergeBeatPages", () => {
  it("drops duplicates across pages keeping order", () => {
    const b = (id: string) => ({ id, title: id, producer: "@p", bpm: 90, genre: "", mood: "", duration: "1:00" });
    expect(mergeBeatPages([{ rows: [b("a"), b("b")] }, { rows: [b("b"), b("c")] }]).map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
});
