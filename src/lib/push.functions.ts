import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Sends a test push to the signed-in user's own devices only. */
export const sendTestPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const jwk = process.env["VAPID_KEY_JWK"];
    if (!jwk) return { devices: 0, sent: 0, error: "Push is not configured on the server." };
    const { data: subs } = await context.supabase
      .from("push_subscriptions" as never)
      .select("id,endpoint,p256dh,auth")
      .eq("user_id", context.userId)
      .eq("is_active", true);
    const list = (subs ?? []) as { id: string; endpoint: string; p256dh: string; auth: string }[];
    const { sendWebPush } = await import("./webpush.server");
    let sent = 0;
    const codes: number[] = [];
    for (const s of list) {
      try {
        const st = await sendWebPush(s, JSON.stringify({ title: "Beat Room", body: "Test notification — push works on this device.", url: "/?go=notifs", tag: "test" }), jwk);
        codes.push(st);
        if (st < 300) sent++;
        else if (st === 404 || st === 410) await context.supabase.from("push_subscriptions" as never).delete().eq("id", s.id);
      } catch (e) { codes.push(0); console.error("test push", e); }
    }
    return { devices: list.length, sent, codes };
  });
