import { describe, expect, it } from "vitest";
import { instagramHref, normalizeInstagram } from "./instagram";

describe("instagram", () => {
  it("normalizes @, plain and URL forms", () => {
    expect(normalizeInstagram("@Stefano.Rossi")).toBe("stefano.rossi");
    expect(normalizeInstagram("https://www.instagram.com/stefano.rossi/?hl=it")).toBe("stefano.rossi");
    expect(normalizeInstagram("  ")).toBe("");
    expect(normalizeInstagram("bad name!")).toBe("");
  });
  it("links to the exact profile", () => {
    expect(instagramHref("weste", "iPhone")).toBe("https://www.instagram.com/weste/");
    expect(instagramHref("weste", "Android")).toContain("instagram.com/_u/weste/");
  });
});
