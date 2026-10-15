import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Ice = { urls: string | string[]; username?: string; credential?: string };

/**
 * Short-lived TURN credentials for signed-in users (Cloudflare Realtime TURN).
 * Keys stay on the server; without them only STUN is returned.
 */
export const getIceServers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<{ servers: Ice[]; turn: boolean }> => {
    const stun: Ice[] = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
    const id = process.env["CLOUDFLARE_TURN_KEY_ID"];
    const token = process.env["CLOUDFLARE_TURN_API_TOKEN"];
    if (!id || !token) return { servers: stun, turn: false };
    try {
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl: 86400 }),
      });
      if (!r.ok) { console.error("[turn]", r.status, await r.text()); return { servers: stun, turn: false }; }
      const j = (await r.json()) as { iceServers: Ice | Ice[] };
      const list = Array.isArray(j.iceServers) ? j.iceServers : [j.iceServers];
      return { servers: [...stun, ...list], turn: true };
    } catch (e) {
      console.error("[turn]", e);
      return { servers: stun, turn: false };
    }
  });
