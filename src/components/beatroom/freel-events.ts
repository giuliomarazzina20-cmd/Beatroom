import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** What viewers do on a Freel. The server decides what counts; only the Freel's author can read the totals. */
export type FreelEventKind = "view" | "swipe" | "like" | "comments_open" | "buddy_send";
export type FreelAuthorStats = { views: number; viewers: number; swipes: number; likes: number; commentOpens: number; buddySends: number };

/** Fire and forget: a lost event never interrupts watching. The author's own actions are ignored by the server. */
export function recordFreelEvent(id: string, kind: FreelEventKind): void {
  void supabase.rpc("record_freel_event", { _id: id, _kind: kind }).then(({ error }) => { if (error) console.warn("[freels] event not recorded", kind, error.code); });
}

/** Totals of one Freel, readable only by its author (the server refuses everyone else). */
export function useFreelAuthorStats(id: string, enabled: boolean) {
  return useQuery({
    queryKey: ["freel-author-stats", id], enabled, staleTime: 0,
    queryFn: async (): Promise<FreelAuthorStats> => {
      const { data, error } = await supabase.rpc("freel_author_stats", { _id: id });
      if (error) throw error;
      const r = data?.[0];
      return { views: r?.views ?? 0, viewers: r?.viewers ?? 0, swipes: r?.swipes ?? 0, likes: r?.likes ?? 0, commentOpens: r?.comment_opens ?? 0, buddySends: r?.buddy_sends ?? 0 };
    },
  });
}
