import { describe, expect, it, vi } from "vitest";
import { RenderJobs } from "./solo-render-jobs";
describe("shared render jobs", () => {
  it("clearing during a render prevents old same-key work from entering the new session cache", async () => {
    const jobs = new RenderJobs<number>(); let settle: ((n: number) => void) | undefined;
    const old = jobs.run("t:", "t:1", () => new Promise<number>((resolve) => { settle = resolve; }));
    await Promise.resolve(); jobs.clear("t:");
    expect(await jobs.run("t:", "t:1", async () => 2)).toBe(2);
    settle?.(1); expect(await old).toBe(1);
    expect(await jobs.run("t:", "t:1", async () => 3)).toBe(2);
  });
  it("shares simultaneous renders and reuses the same final file", async () => {
    const jobs = new RenderJobs<object>(); const file = {}; const work = vi.fn(async () => file);
    const [a, b] = await Promise.all([jobs.run("take:", "take:1", work), jobs.run("take:", "take:1", work)]);
    expect(a).toBe(b); expect(work).toHaveBeenCalledTimes(1);
    expect(await jobs.run("take:", "take:1", work)).toBe(file); expect(work).toHaveBeenCalledTimes(1);
  });
  it("late old jobs do not evict the current version", async () => {
    const jobs = new RenderJobs<number>(); let resolveOld: ((n: number) => void) | undefined;
    const old = jobs.run("t:", "t:old", () => new Promise<number>((r) => { resolveOld = r; }));
    await Promise.resolve(); await jobs.run("t:", "t:new", async () => 2);
    resolveOld?.(1); await old;
    const rerender = vi.fn(async () => 3);
    expect(await jobs.run("t:", "t:new", rerender)).toBe(2); expect(rerender).not.toHaveBeenCalled();
  });
  it("retries failures and clear does not repopulate from abandoned work", async () => {
    const jobs = new RenderJobs<number>();
    await expect(jobs.run("t:", "t:1", async () => { throw new Error("failed"); })).rejects.toThrow("failed");
    expect(await jobs.run("t:", "t:1", async () => 1)).toBe(1);
    jobs.clear("t:"); const work = vi.fn(async () => 2);
    expect(await jobs.run("t:", "t:1", work)).toBe(2); expect(work).toHaveBeenCalledTimes(1);
  });
});