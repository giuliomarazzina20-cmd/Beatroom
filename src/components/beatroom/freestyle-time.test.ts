import { describe, expect, it } from "vitest";
import { fsTimeLabel } from "./screens-social";

// Prompt 23: the profile line floors to whole minutes; residual seconds carry over
// server-side (profiles.freestyle_seconds), so the label never rounds up.
describe("fsTimeLabel (verified freestyle time)", () => {
  it("floors whole minutes at the 59/60 boundary", () => {
    expect(fsTimeLabel(0)).toBe("0 min freestyle");
    expect(fsTimeLabel(1)).toBe("1 min freestyle");
    expect(fsTimeLabel(59)).toBe("59 min freestyle");
    expect(fsTimeLabel(60)).toBe("1 h freestyle");
    expect(fsTimeLabel(61)).toBe("1 h 1 min freestyle");
    expect(fsTimeLabel(380)).toBe("6 h 20 min freestyle");
  });
});

// Mirror of the server-side credit rule in session_heartbeat(): a heartbeat credits
// min(elapsed, 45s) only when the previous beat is within 75s and another participant
// is present. Kept pure here so the rule is testable without waiting real time.
export function creditSeconds(prevMs: number | null, nowMs: number, otherPresent: boolean): number {
  if (prevMs === null || !otherPresent) return 0;
  const elapsed = nowMs - prevMs;
  if (elapsed > 75_000) return 0;
  return Math.max(0, Math.floor(Math.min(elapsed, 45_000) / 1000));
}

describe("credit rule mirror", () => {
  it("credits a normal 15s heartbeat with another participant present", () => {
    expect(creditSeconds(1_000_000, 1_015_000, true)).toBe(15);
  });
  it("caps a long gap at 45s", () => {
    expect(creditSeconds(1_000_000, 1_070_000, true)).toBe(45);
  });
  it("credits nothing on first sight, after a reconnect gap, or when alone", () => {
    expect(creditSeconds(null, 1_000_000, true)).toBe(0);
    expect(creditSeconds(1_000_000, 1_080_000, true)).toBe(0);
    expect(creditSeconds(1_000_000, 1_015_000, false)).toBe(0);
  });
});

// Mirror of the per-session round-up in session_heartbeat(): each live session's
// seconds round up to whole minutes before joining the profile total.
export function sessionMinutes(secs: number): number { return Math.ceil(secs / 60); }
describe("per-session minutes round up", () => {
  it("1 min 30 s becomes 2 minutes", () => { expect(sessionMinutes(90)).toBe(2); });
  it("exact minutes stay exact; any extra second adds one", () => {
    expect(sessionMinutes(60)).toBe(1);
    expect(sessionMinutes(61)).toBe(2);
    expect(sessionMinutes(0)).toBe(0);
  });
});
