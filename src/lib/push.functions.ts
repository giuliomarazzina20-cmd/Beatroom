import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const VARIANTS = {
  1: { title: "New beat", body: "weste ha pubblicato un nuovo beat" },
  2: { title: "Freestyle invite", body: "spipox77 ti ha invitato a fare freestyle" },
  3: { title: "Beat rating", body: "Il tuo beat è stato valutato 5 stelle ⭐️" },
} as const;

/** Sends a test push (one of three variants) to the signed-in user's own devices only. */
export const sendTestPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { variant: 1 | 2 | 3 }) => {
    const v = Number(d?.variant);
    if (v !== 1 && v !== 2 && v !== 3) throw new Error("Invalid variant");
    return { variant: v as 1 | 2 | 3 };
  })
  .handler(async ({ context, data }) => {
    const jwk = process.env["VAPID_KEY_JWK"];
    if (!jwk) return { devices: 0, sent: 0, error: "Push is not configured on the server." };
    const { data: subs } = await context.supabase
      .from("push_subscriptions" as never)
      .select("id,endpoint,p256dh,auth")
      .eq("user_id", context.userId)
      .eq("is_active", true);
    const list = (subs ?? []) as { id: string; endpoint: string; p256dh: string; auth: string }[];
    const { sendWebPush } = await import("./webpush.server");
    const v = VARIANTS[data.variant];
    const payload = JSON.stringify({ ...v, url: "/?go=notifs", tag: `test-${data.variant}-${Date.now()}` });
    let sent = 0;
    const codes: number[] = [];
    for (const s of list) {
      try {
        const st = await sendWebPush(s, payload, jwk);
        codes.push(st);
        if (st < 300) sent++;
        else if (st === 404 || st === 410) await context.supabase.from("push_subscriptions" as never).delete().eq("id", s.id);
      } catch (e) { codes.push(0); console.error("test push", e); }
    }
    return { devices: list.length, sent, codes };
  });
