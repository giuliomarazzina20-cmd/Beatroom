import { describe, expect, it } from "vitest";
import { elapsedLabel, musicalPosition } from "./solo-record-clock";
import { FREESTYLE_WORDS, takeWords } from "@/data/freestyleWords";

describe("Solo Recording musical rules", () => {
  it("shows four count-in beats before the shared start", () => {
    expect([0, .5, 1, 1.5].map((t) => musicalPosition(t, 2, 120, 16).beat)).toEqual([0, 1, 2, 3]);
    expect(musicalPosition(2, 2, 120, 16).countingIn).toBe(false);
  });
  it.each([8, 16, 32])("ends %i bars exactly on its musical boundary", (bars) => {
    const duration = bars * 4 * 60 / 90;
    expect(musicalPosition(2 + duration - .01, 2, 90, bars).ended).toBe(false);
    expect(musicalPosition(2 + duration, 2, 90, bars)).toMatchObject({ ended: true, bar: bars, elapsed: duration });
  });
  it("changes the word group only at the next four-bar downbeat", () => {
    expect(musicalPosition(7.999, 0, 120, 16).wordGroup).toBe(0);
    expect(musicalPosition(8, 0, 120, 16)).toMatchObject({ bar: 5, beat: 0, wordGroup: 1 });
    expect(musicalPosition(16, 0, 120, 16).wordGroup).toBe(2);
  });
  it("prepares an Italian word for each four-bar group without adjacent duplicates", () => {
    const words = takeWords(32, () => 0);
    expect(words).toHaveLength(8);
    expect(words.every((w) => FREESTYLE_WORDS.includes(w))).toBe(true);
    expect(words.every((w, i) => i === 0 || w !== words[i - 1])).toBe(true);
  });
  it("recovers after missing frames directly from the clock with no accumulated drift", () => {
    expect(musicalPosition(2, 2, 120, 32)).toMatchObject({ bar: 1, beat: 0, elapsed: 0 });
    expect(musicalPosition(21.25, 2, 120, 32)).toMatchObject({ bar: 10, beat: 2, elapsed: 19.25, wordGroup: 2 });
  });
  it("counts 16 musical seconds for 8 bars at 120 BPM, excluding count-in", () => {
    expect(musicalPosition(1.5, 2, 120, 8)).toMatchObject({ elapsed: 0, countingIn: true, duration: 16 });
    expect(musicalPosition(18, 2, 120, 8)).toMatchObject({ elapsed: 16, duration: 16, ended: true, bar: 8, beat: 3 });
  });
  it.each([8, 16, 32])("keeps all %i bars and beat indicators bounded, including well after the end", (bars) => {
    for (let i = 0; i < bars * 4; i++) expect(musicalPosition(2 + i * .5, 2, 120, bars)).toMatchObject({ bar: Math.floor(i / 4) + 1, beat: i % 4 });
    expect(musicalPosition(1000, 2, 120, bars)).toMatchObject({ bar: bars, beat: 3, elapsed: bars * 2, ended: true });
  });
  it("has no phantom count-in indicator during the technical lead when clicks are disabled", () => {
    expect(musicalPosition(10, 10.15, 120, 8, null)).toMatchObject({ beat: -1, elapsed: 0, countingIn: true });
    expect(musicalPosition(10.15, 10.15, 120, 8, null)).toMatchObject({ beat: 0, bar: 1, elapsed: 0, countingIn: false });
  });
  it("does not round REC elapsed forward ahead of the audio clock", () => {
    expect(elapsedLabel(.99)).toBe("00:00"); expect(elapsedLabel(15.99)).toBe("00:15"); expect(elapsedLabel(16)).toBe("00:16");
  });
});
it("ends full-beat takes on the actual file boundary rather than a rounded bar", () => {
  expect(musicalPosition(183.24, 0, 120, 92, null, 183.25).ended).toBe(false);
  expect(musicalPosition(183.25, 0, 120, 92, null, 183.25)).toMatchObject({ ended: true, duration: 183.25, elapsed: 183.25 });
});

describe("recording timeline", () => {
  it("fills by beat position over beat duration", async () => {
    const { timelineFill } = await import("./solo-record-clock");
    expect(timelineFill(15, 60)).toBe(0.25);
    expect(timelineFill(0, 60)).toBe(0);
    expect(timelineFill(60, 60)).toBe(1);
    expect(timelineFill(75, 60)).toBe(1);
    expect(timelineFill(5, 0)).toBe(0);
  });
  it("starts a session with voice monitoring at zero", async () => {
    const { SOLO_SESSION_MIX } = await import("./solo-record-state");
    expect(SOLO_SESSION_MIX.voice).toBe(0);
  });
});
