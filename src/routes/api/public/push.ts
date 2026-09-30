import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Called by the database right after a notification row is created.
// The caller is not trusted: we only push a real, fresh notification once.
export const Route = createFileRoute("/api/public/push")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = z.object({ id: z.string().uuid() }).safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("Bad request", { status: 400 });
        const jwk = process.env['VAPID_KEY_JWK'];
        if (!jwk) return new Response("Not configured", { status: 500 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { sendWebPush } = await import("@/lib/webpush.server");
        const since = new Date(Date.now() - 5 * 60_000).toISOString();
        const { data: n } = await supabaseAdmin.from("notifications")
          .update({ pushed_at: new Date().toISOString() })
          .eq("id", parsed.data.id).is("pushed_at", null).gte("created_at", since)
          .select("id,recipient_id,actor_id,type,entity_id,title,body").maybeSingle();
        if (!n) return new Response("ok");
        if (n.actor_id && n.actor_id === n.recipient_id) return new Response("ok");
        const { data: subs } = await supabaseAdmin.from("push_subscriptions")
          .select("id,endpoint,p256dh,auth").eq("user_id", n.recipient_id).eq("is_active", true);
        const go = !n.entity_id ? "notifs" : n.type === "new_follower" || n.type === "new_buddy" ? `user:${n.entity_id}` : `beat:${n.entity_id}`;
        const payload = JSON.stringify({ title: n.title || "Beat Room", body: n.body, url: `/?go=${encodeURIComponent(go)}`, tag: n.id });
        let sent = 0;
        for (const s of subs ?? []) {
          try {
            const st = await sendWebPush(s, payload, jwk);
            if (st === 404 || st === 410) await supabaseAdmin.from("push_subscriptions").delete().eq("id", s.id);
            else if (st < 300) { sent++; await supabaseAdmin.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).eq("id", s.id); }
          } catch (e) { console.error("push error", e); }
        }
        return Response.json({ sent });
      },
    },
  },
});
