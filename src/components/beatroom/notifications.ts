import { supabase } from "@/integrations/supabase/client";

/** Central notification service. Rows are created by the database (triggers / record_beat_use),
 *  never by components, so a future Web Push sender can reuse the same types. */
export type NotifType = "new_follower" | "new_buddy" | "producer_new_beat" | "beat_rating" | "beat_used" | "saved_beat" | "beat_comment" | "beatroom_invite" | "invite_declined";
export type Notif = { id: string; type: NotifType; actor_id: string | null; entity_id: string | null; title: string; body: string; read: boolean; created_at: string };

export async function loadNotifications(uid: string): Promise<Notif[]> {
  const { data } = await supabase.from("notifications").select("id,type,actor_id,entity_id,title,body,read,created_at").eq("recipient_id", uid).order("created_at", { ascending: false }).limit(100);
  return (data ?? []) as Notif[];
}

export async function markRead(uid: string, id?: string) {
  let q = supabase.from("notifications").update({ read: true }).eq("recipient_id", uid).eq("read", false);
  if (id) q = q.eq("id", id);
  await q;
}

export function subscribeNotifications(uid: string, onChange: () => void) {
  const ch = supabase.channel(`notifs-${uid}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${uid}` }, onChange)
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}

/** Where tapping a notification leads */
export function notifTarget(n: Notif): { k: "user"; name: string } | { k: "beat"; id: string } | { k: "invite"; id: string } | null {
  if (!n.entity_id) return null;
  if (n.type === "beatroom_invite") return { k: "invite", id: n.entity_id };
  if (n.type === "new_follower" || n.type === "new_buddy" || n.type === "invite_declined") return { k: "user", name: n.entity_id };
  return { k: "beat", id: n.entity_id };
}

export function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "now"; if (s < 3600) return `${Math.floor(s / 60)}m`; if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}
