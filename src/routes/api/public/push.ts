import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { notificationGo } from "@/lib/notification-target";

// Called by the database right after a notification row is created.
// The caller is not trusted: we only push a real, fresh notification once.
const PREF: Record<string, "freestyle_invites" | "beat_ratings" | "followed_producer_new_beats"> = {
  beatroom_invite: "freestyle_invites",
  beat_rating: "beat_ratings",
  producer_new_beat: "followed_producer_new_beats",
};

export const Route = createFileRoute("/api/public/push")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = z.object({ id: z.string().uuid() }).safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("Bad request", { status: 400 });
        const jwk = process.env['VAPID_KEY_JWK'];
        if (!jwk) return new Response("Not configured", { status: 500 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const given = request.headers.get("x-push-token") ?? "";
        const { data: tok } = await supabaseAdmin.from("internal_push_token").select("token").eq("id", 1).maybeSingle();
        if (!tok?.token || given.length !== tok.token.length || given !== tok.token) return new Response("Unauthorized", { status: 401 });
        const { sendWebPush } = await import("@/lib/webpush.server");
        const since = new Date(Date.now() - 5 * 60_000).toISOString();
        const { data: n } = await supabaseAdmin.from("notifications")
          .update({ pushed_at: new Date().toISOString() })
          .eq("id", parsed.data.id).is("pushed_at", null).gte("created_at", since)
          .select("id,recipient_id,actor_id,type,entity_id,title,body").maybeSingle();
        if (!n) return Response.json({ skipped: "not fresh or already pushed" });
        if (n.actor_id && n.actor_id === n.recipient_id) return Response.json({ skipped: "self" });

        // Server-side preferences (missing row = all on)
        const { data: pref } = await supabaseAdmin.from("notification_preferences").select("*").eq("user_id", n.recipient_id).maybeSingle();
        const key = PREF[n.type];
        if (pref && (!pref.push_enabled || (key && !pref[key]))) return Response.json({ skipped: "preference off" });

        const { count } = await supabaseAdmin.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_id", n.recipient_id).eq("read", false);
        const { data: subs } = await supabaseAdmin.from("push_subscriptions")
          .select("id,endpoint,p256dh,auth").eq("user_id", n.recipient_id).eq("is_active", true);
        const go = notificationGo(n);
        const payload = JSON.stringify({
          notificationId: n.id, type: n.type, title: n.title || "Beat Room", body: n.body,
          url: `/?go=${encodeURIComponent(go)}`, tag: n.id, badgeCount: count ?? 0,
          ...(n.type === "beatroom_invite" ? { inviteId: n.entity_id } : n.entity_id?.startsWith("db:") ? { beatId: n.entity_id } : {}),
        });
        let sent = 0, failed = 0, removed = 0;
        for (const s of subs ?? []) {
          try {
            const st = await sendWebPush(s, payload, jwk);
            if (st === 404 || st === 410) { removed++; await supabaseAdmin.from("push_subscriptions").delete().eq("id", s.id); }
            else if (st < 300) { sent++; await supabaseAdmin.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).eq("id", s.id); }
            else failed++;
          } catch (e) { failed++; console.error("push error", e); }
        }
        console.log(`push ${n.type} → ${n.recipient_id}: sent ${sent}, failed ${failed}, removed ${removed}`);
        return Response.json({ sent, failed, removed });
      },
    },
  },
});
