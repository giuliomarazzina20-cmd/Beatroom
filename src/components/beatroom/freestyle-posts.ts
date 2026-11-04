import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FREESTYLE_COLUMNS, toSession, type FreestyleRecord } from "./freestyle-record";
export const POST_QUERY = ["freestyle-posts"] as const;
export function useFreestylePosts(uid: string | null, author?: string) {
  return useInfiniteQuery({
    queryKey: [...POST_QUERY, uid, author ?? "all"], enabled: !!uid,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let query = supabase.from("freestyles").select(FREESTYLE_COLUMNS).eq("visibility", "public").order("created_at", { ascending: false }).order("id", { ascending: false }).range(pageParam, pageParam + 19);
      if (author) query = query.eq("user_id", author);
      const { data, error } = await query;
      if (error) throw error;
      return (data as FreestyleRecord[]).map(toSession);
    },
    getNextPageParam: (last, pages) => last.length === 20 ? pages.length * 20 : undefined,
    staleTime: 0,
  });
}
export { useQueryClient };