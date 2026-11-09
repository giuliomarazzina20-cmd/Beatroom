import { describe, expect, it } from "vitest";
import { locatePost, postAriaLabel } from "./post-grid";
import type { Session } from "./data";

const post = (id: string, over: Partial<Session> = {}): Session => ({ id, title: `Take ${id}`, participants: ["Me"], beat: "b1", secs: 95, date: "1 Jan", ...over });

describe("locatePost", () => {
  it("finds a post on the first page", () => {
    expect(locatePost([[post("a"), post("b"), post("c")]], "b", true)).toBe(1);
  });
  it("finds a post on a later page with the flat index", () => {
    expect(locatePost([[post("a"), post("b")], [post("c"), post("d")]], "d", false)).toBe(3);
  });
  it("asks for more pages while the post may be unloaded", () => {
    expect(locatePost([[post("a")]], "z", true)).toBe("more");
  });
  it("reports a post that no longer exists once every page is loaded", () => {
    expect(locatePost([[post("a")]], "z", false)).toBe("missing");
  });
  it("treats an empty first page as more when pagination continues", () => {
    expect(locatePost([], "z", true)).toBe("more");
  });
});

describe("postAriaLabel", () => {
  it("labels an audio post with title, author and duration", () => {
    expect(postAriaLabel(post("a", { mime: "audio/mp4" }), "weste")).toBe("Take a — Audio post by @weste, 01:35");
  });
  it("labels a video post as video", () => {
    expect(postAriaLabel(post("a", { mime: "video/webm" }), "weste")).toContain("Video post by @weste");
  });
  it("defaults to audio when the mime is missing", () => {
    expect(postAriaLabel(post("a"), "weste")).toContain("Audio post");
  });
});
