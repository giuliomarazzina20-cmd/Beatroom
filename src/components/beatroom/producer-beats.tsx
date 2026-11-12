import { useInfiniteQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { BeatRow } from "./ui";
import { useStore } from "./store";
import { listProducerBeats, mergeBeatPages } from "./social";

/** Published beats of a visited producer, paginated and keyed by producer id so a previous producer's response never shows here. */
export function ProducerBeatList({ producerId }: { producerId: string }) {
  const s = useStore();
  const q = useInfiniteQuery({
    queryKey: ["producer-beats", producerId],
    queryFn: ({ pageParam }) => listProducerBeats(producerId, pageParam, s.profiles),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last.more ? all.length : undefined),
  });
  const beats = mergeBeatPages(q.data?.pages ?? []);
  return (
    <>
      <h2 className="px-5 pb-2 pt-6 font-display text-lg font-bold lg:pt-8">Beats</h2>
      {q.isPending && <div role="status" aria-label="Loading beats" className="grid grid-cols-1 gap-2 px-4 lg:grid-cols-2">{[0, 1, 2].map((i) => <div key={i} className="h-[70px] animate-pulse rounded-2xl border border-border bg-surface" />)}</div>}
      {q.isError && !beats.length && <div role="alert" className="px-5"><p className="text-sm text-muted-foreground">Couldn't load beats.</p><Button variant="ghost" onClick={() => void q.refetch()}>Retry</Button></div>}
      {q.isSuccess && !beats.length && <p className="px-5 text-sm text-muted-foreground">No beats yet</p>}
      {beats.length > 0 && <div className="grid grid-cols-1 gap-2 px-4 lg:grid-cols-2">{beats.map((b) => <BeatRow key={b.id} b={b} pill noProducerLink />)}</div>}
      {q.isFetchNextPageError && <div role="alert" className="px-5 pt-2"><p className="text-sm text-muted-foreground">Couldn't load more beats.</p><Button variant="ghost" onClick={() => void q.fetchNextPage()}>Retry</Button></div>}
      {q.hasNextPage && !q.isFetchNextPageError && <div className="px-5 pt-3"><Button variant="outline" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{q.isFetchingNextPage ? "Loading…" : "Load more"}</Button></div>}
    </>
  );
}
