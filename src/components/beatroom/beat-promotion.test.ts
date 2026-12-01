import { describe, expect, it } from "vitest";
import { canPromoteBeat } from "./store";

describe("Beat promotion availability", () => {
  it("is shown only to accounts that have a producer role", () => {
    expect(canPromoteBeat("producer")).toBe(true);
    expect(canPromoteBeat("both")).toBe(true);
    expect(canPromoteBeat("freestyler")).toBe(false);
    expect(canPromoteBeat(undefined)).toBe(false);
  });
});
