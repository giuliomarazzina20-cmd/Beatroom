import { describe, expect, it } from "vitest";
import type { Beat } from "./data";
import { addTags, cleanTag, searchBeats, tagKey, TAG_LIMIT } from "./beat-search";

const beat = (title: string, producer: string, hashtags: string[] = []): Beat => ({ id: title, title, producer, bpm: 90, genre: "Trap", mood: "", duration: "2:00", hashtags });
const CATALOG = [
  beat("MIDNIGHT IN MILAN", "@stesweet", ["ShivaTypeBeat"]),
  beat("PIENO DI SNEAKERS", "@stesweet"),
  beat("CODEINA", "@stesweet", ["ShivaTypeBeat", "Dark"]),
  beat("Shiva Type Beat", "@stesweet"),
  beat("OPINEL", "@mola"),
];
const titles = (q: string) => searchBeats(CATALOG, q).map((h) => h.beat.title);

describe("beat hashtags", () => {
  it("treats spaces, #, capitals and separators as the same tag", () => {
    expect(tagKey("Shiva type beat")).toBe(tagKey("#ShivaTypeBeat"));
    expect(tagKey("shiva-type-beat")).toBe(tagKey("#ShivaTypeBeat"));
  });

  it("stores a multiword phrase as one tag without the #", () => {
    expect(cleanTag("  #shiva type beat ")).toBe("ShivaTypeBeat");
    expect(cleanTag("#ShivaTypeBeat")).toBe("ShivaTypeBeat");
  });

  it("does not add the same tag twice", () => {
    expect(addTags(["ShivaTypeBeat"], "shiva-type-beat, #Dark")).toEqual(["ShivaTypeBeat", "Dark"]);
  });

  it("ignores empty tags and stops at the limit", () => {
    expect(addTags([], " , # ")).toEqual([]);
    expect(addTags([], Array.from({ length: 14 }, (_, i) => `tag${i}`).join(","))).toHaveLength(TAG_LIMIT);
  });
});

describe("beat search", () => {
  it("finds every beat with the hashtag, whatever its title", () => {
    const hits = searchBeats(CATALOG, "Shiva type beat");
    expect(hits.map((h) => h.beat.title)).toEqual(["Shiva Type Beat", "MIDNIGHT IN MILAN", "CODEINA"]);
    expect(hits[1]!.tag).toBe("ShivaTypeBeat");
  });

  it("puts the exact title first", () => {
    expect(titles("shiva type beat")[0]).toBe("Shiva Type Beat");
  });

  it("ignores capitalization for titles and producers", () => {
    expect(titles("pieno")).toEqual(["PIENO DI SNEAKERS"]);
    expect(titles("MOLA")).toEqual(["OPINEL"]);
  });

  it("surfaces the intended beat for a misspelled title", () => {
    expect(titles("Pieno di snekaers")[0]).toBe("PIENO DI SNEAKERS");
    expect(titles("opinle")).toEqual(["OPINEL"]);
  });

  it("ranks exact hashtag matches ahead of approximate titles", () => {
    const list = [beat("DARC", "@a"), beat("NIGHT", "@b", ["Dark"])];
    expect(searchBeats(list, "dark").map((h) => h.beat.title)).toEqual(["NIGHT", "DARC"]);
  });

  it("returns nothing when no beat is close enough", () => {
    expect(titles("zznotabeatzz")).toEqual([]);
    expect(titles("   ")).toEqual([]);
  });
});
