import { describe, expect, it } from "vitest";
import { canPromoteBeat } from "./store";

describe("Beat promotion availability", () => {
  it("is available only in the active Producer mode", () => {
    expect(canPromoteBeat("producer")).toBe(true);
    expect(canPromoteBeat("freestyler")).toBe(false);
  });
});