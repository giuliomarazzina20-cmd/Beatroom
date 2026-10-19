import { describe, expect, it } from "vitest";
import { simonSession, SIMON_NAME } from "./simon";
import type { SessionCfg } from "./store";

const cfg = { mode: "random", room: "real-room", vis: "public", invited: ["real-friend"], participants: ["me", "real-friend"], turnOn: true } as SessionCfg;

describe("Simon test calls", () => {
  it("automatically connects the named bot alongside the caller", () => {
    expect(simonSession(cfg, "caller").participants).toEqual(["caller", SIMON_NAME]);
    expect(simonSession(cfg, "caller").bot).toBe("simon");
  });
  it("cannot create a real room, invite an account or appear in public lives", () => {
    const session = simonSession(cfg, "caller");
    expect(session.room).toBeUndefined();
    expect(session.invited).toEqual([]);
    expect(session.vis).toBe("private");
  });
  it("keeps beat control with the caller", () => {
    expect(simonSession(cfg, "caller").host).toBe(true);
    expect(simonSession(cfg, "caller").turnOn).toBe(false);
  });
});