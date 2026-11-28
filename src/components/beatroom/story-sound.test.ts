import { afterEach, describe, expect, test, vi } from "vitest";
import { unlockStorySound } from "./story-sound";

afterEach(() => vi.unstubAllGlobals());

describe("story opening audio", () => {
  test("unlocks audio synchronously on the opening tap, before private media loads", () => {
    const resume = vi.fn(() => Promise.resolve());
    const source = { buffer: null, connect: vi.fn(), start: vi.fn(), disconnect: vi.fn(), onended: null };
    class Context {
      sampleRate = 48000;
      destination = {};
      resume = resume;
      createBuffer = vi.fn(() => ({ duration: 1 / 48000 }));
      createBufferSource = () => source;
    }
    vi.stubGlobal("AudioContext", Context);
    const context = unlockStorySound();
    expect(resume).toHaveBeenCalledTimes(1);
    expect(source.start).toHaveBeenCalledTimes(1);
    expect(source.connect).toHaveBeenCalledWith(context.destination);
  });
});