import type { SessionCfg } from "./store";

export const SIMON_ACCEPT_MS = 900;
export const SIMON_NAME = "Simon (bot)";

/** No room id means no WebRTC, presence, invitations or live listing for the bot. */
export function simonSession(cfg: SessionCfg, me: string): SessionCfg {
  const { room: _room, ...local } = cfg;
  return { ...local, bot: "simon", host: true, vis: "private", turnOn: false, invited: [], participants: [me, SIMON_NAME] };
}