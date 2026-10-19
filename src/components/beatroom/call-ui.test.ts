import { describe, expect, it } from "vitest";
import { CALL_REVEAL_MS, createCallActionLock } from "./call-ui";

describe("call interaction timing", () => {
  it("hides secondary actions after four seconds", () => {
    expect(CALL_REVEAL_MS).toBe(4000);
  });
  it("starts only one recording until its action completes", () => {
    const lock = createCallActionLock();
    expect(lock.acquire("record")).toBe(true);
    expect(lock.acquire("record")).toBe(false);
    lock.release("record");
    expect(lock.acquire("record")).toBe(true);
  });
  it("locks each invite independently and allows retry after completion", () => {
    const lock = createCallActionLock();
    expect(lock.acquire("invite:buddy")).toBe(true);
    expect(lock.acquire("invite:buddy")).toBe(false);
    expect(lock.acquire("invite:other")).toBe(true);
    lock.release("invite:buddy");
    expect(lock.acquire("invite:buddy")).toBe(true);
  });
  it("prevents duplicate next-beat actions without locking other controls", () => {
    const lock = createCallActionLock();
    expect(lock.acquire("next")).toBe(true);
    expect(lock.acquire("next")).toBe(false);
    expect(lock.acquire("request")).toBe(true);
    expect(lock.acquire("request")).toBe(false);
    lock.release("next");
    expect(lock.acquire("next")).toBe(true);
  });
});