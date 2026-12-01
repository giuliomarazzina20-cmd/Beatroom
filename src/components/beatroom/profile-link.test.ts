import { describe, expect, it } from "vitest";
import { headerModeLabel, profileFromPath, profileShareUrl, roleLine, PUBLISHED_ORIGIN } from "./profile-link";

describe("profile header title", () => {
  it("shows the active mode only for accounts with both roles", () => {
    expect(headerModeLabel("both", "freestyler")).toBe("Freestyler");
    expect(headerModeLabel("both", "producer")).toBe("Producer");
    expect(headerModeLabel("freestyler", "freestyler")).toBeNull();
    expect(headerModeLabel("producer", "producer")).toBeNull();
  });
});

describe("role line under the bio", () => {
  it("describes the enabled roles, not the active view", () => {
    expect(roleLine("freestyler")).toBe("Freestyler");
    expect(roleLine("producer")).toBe("Producer");
    expect(roleLine("both")).toBe("Producer / Freestyler");
  });
});

describe("shared profile link", () => {
  it("points at the profile route of the published app", () => {
    expect(profileShareUrl("stesweet", "https://beatroom.lovable.app")).toBe("https://beatroom.lovable.app/u/stesweet");
    expect(profileShareUrl("@stesweet", "https://example.com")).toBe("https://example.com/u/stesweet");
  });
  it("never shares a preview or local address", () => {
    expect(profileShareUrl("a", "http://localhost:8080")).toBe(`${PUBLISHED_ORIGIN}/u/a`);
    expect(profileShareUrl("a", "https://id-preview--abc.lovable.app")).toBe(`${PUBLISHED_ORIGIN}/u/a`);
  });
  it("has no link without a username", () => { expect(profileShareUrl("  ")).toBe(""); });
  it("round-trips through the profile path", () => {
    expect(profileFromPath(new URL(profileShareUrl("ste.sweet_1", "https://example.com")).pathname)).toBe("ste.sweet_1");
    expect(profileFromPath("/")).toBeNull();
    expect(profileFromPath("/u/")).toBeNull();
    expect(profileFromPath("/u/a/b")).toBeNull();
  });
});
