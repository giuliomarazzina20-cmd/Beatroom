import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DEMO_MODE } from "./demo";

/**
 * Demo-only: lets a signed-in demo account switch to another demo account without a password.
 * Both the caller and the target must be listed in demo_accounts. Returns a one-time sign-in token.
 */
export const demoSwitch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ to: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    if (!DEMO_MODE) return { ok: false as const, error: "Demo mode is off." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows } = await supabaseAdmin.from("demo_accounts").select("user_id").in("user_id", [context.userId, data.to]);
    const ids = new Set((rows ?? []).map((r) => r.user_id));
    if (!ids.has(context.userId)) return { ok: false as const, error: "Only demo accounts can switch." };
    if (!ids.has(data.to)) return { ok: false as const, error: "That account isn't a demo account." };
    const { data: u, error: ue } = await supabaseAdmin.auth.admin.getUserById(data.to);
    if (ue || !u.user?.email) return { ok: false as const, error: "Demo account not found." };
    const { data: link, error } = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email: u.user.email });
    if (error || !link.properties?.hashed_token) return { ok: false as const, error: "Couldn't switch account." };
    return { ok: true as const, token: link.properties.hashed_token };
  });
