import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Unread = confirmed messages from others with a server sequence above this user's read position, per chat
 * (1:1 and groups, every kind). Counted by the dm_unread_counts RPC; the client never derives totals from loaded pages.
 */
export type UnreadMap = Map<string, number>;
export const unreadKey = (uid: string) => ["dm-unread", uid] as const;

export function totalUnread(m: UnreadMap | undefined): number {
  let t = 0; for (const v of m?.values() ?? []) t += v; return t;
}
export const badgeLabel = (n: number) => (n > 99 ? "99+" : String(n));

export function useDmUnread(uid: string | null | undefined) {
  return useQuery({
    queryKey: unreadKey(uid ?? ""), enabled: !!uid, refetchOnWindowFocus: true, refetchOnReconnect: true, staleTime: 5000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dm_unread_counts");
      if (error) throw error;
      return new Map((data ?? []).map((r) => [`${r.chat_kind}:${r.chat_id}`, r.unread])) as UnreadMap;
    },
  });
}

/** One app-wide listener: new messages, own read positions (other devices) and group membership refresh the server counts. */
export function DmUnreadSync({ uid }: { uid: string | null | undefined }) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!uid) return;
    let t: number | undefined;
    const bump = () => { clearTimeout(t); t = window.setTimeout(() => { void qc.invalidateQueries({ queryKey: unreadKey(uid) }); void qc.invalidateQueries({ queryKey: ["dm-inbox", uid] }); void qc.invalidateQueries({ queryKey: ["dm-groups", uid] }); }, 250); };
    const ch = supabase.channel(`dm-unread-${uid}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "dm_conversations" }, bump)
      .on("postgres_changes", { event: "*", schema: "public", table: "dm_groups" }, bump)
      .on("postgres_changes", { event: "*", schema: "public", table: "dm_reads", filter: `user_id=eq.${uid}` }, bump)
      .on("postgres_changes", { event: "*", schema: "public", table: "dm_group_members", filter: `user_id=eq.${uid}` }, bump)
      .subscribe((st) => { if (st === "SUBSCRIBED") bump(); });
    const vis = () => { if (document.visibilityState === "visible") bump(); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", vis); void supabase.removeChannel(ch); };
  }, [uid, qc]);
  return null;
}

/** Claim an in-app alert once across tabs of this browser (first visible tab wins). */
export function claimAlert(id: string): boolean {
  if (typeof document === "undefined" || document.visibilityState !== "visible") return false;
  try {
    const k = `br_alert:${id}`;
    if (localStorage.getItem(k)) return false;
    localStorage.setItem(k, String(Date.now()));
    return true;
  } catch { return true; }
}
