import { describe, expect, it } from "vitest";
import { CALL_REVEAL_MS } from "./call-ui";

describe("call interaction timing", () => {
  it("hides secondary actions after four seconds", () => {
    expect(CALL_REVEAL_MS).toBe(4000);
  });
});