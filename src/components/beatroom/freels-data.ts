import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FREESTYLE_COLUMNS, toSession, type FreestyleRecord } from "./freestyle-record";
import { POST_QUERY } from "./freestyle-posts";

const PAGE = 20;
/** Public video freestyles the account can see, newest first: the one recommendation order shared by the Home showcase and the player. */
export function useFreels(uid: string | null) {
  return useInfiniteQuery({
    queryKey: [...POST_QUERY, uid, "freels"], enabled: !!uid,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.from("freestyles").select(FREESTYLE_COLUMNS).eq("visibility", "public").like("audio_mime", "video/%").not("audio_path", "is", null)
        .order("created_at", { ascending: false }).order("id", { ascending: false }).range(pageParam, pageParam + PAGE - 1);
      if (error) throw error;
      return (data as FreestyleRecord[]).map(toSession);
    },
    getNextPageParam: (last, pages) => (last.length === PAGE ? pages.length * PAGE : undefined),
    staleTime: 30_000,
  });
}
/** One Freel by ID (opened from a message); null when it is gone or no longer public. */
export function useFreel(uid: string | null, id: string, enabled: boolean) {
  return useQuery({
    queryKey: [...POST_QUERY, uid, "freel", id], enabled: !!uid && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from("freestyles").select(FREESTYLE_COLUMNS).eq("id", id).eq("visibility", "public").maybeSingle();
      if (error) throw error;
      return data?.audio_path ? toSession(data as FreestyleRecord) : null;
    },
  });
}
