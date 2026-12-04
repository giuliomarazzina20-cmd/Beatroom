import { useRef, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Mic, Send, Video } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { listRelations } from "./social";
import { useStore } from "./store";
import { Avatar, Cover, Sheet, beatIdx } from "./ui";
import { BEATS } from "./data";
import { isVideoMime } from "./recorder";
import type { DmMessage } from "./dm";

type Status = "idle" | "sending" | "sent" | "failed";

/** Paper-plane action on a post: pick one Buddy, confirm, server re-checks Buddy + audience. */
export function SharePostButton({ postId, big }: { postId: string; big?: boolean | undefined }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={(e) => { e.stopPropagation(); setOpen(true); }} aria-label="Send" className="press flex items-center gap-1.5 rounded-full px-2 py-1.5 text-muted-foreground">
        <Send className={big ? "h-6 w-6" : "h-5 w-5"} />
      </button>
      {open && <SharePostSheet postId={postId} onClose={() => setOpen(false)} />}
    </>
  );
}

export function SharePostSheet({ postId, onClose, onSent }: { postId: string; onClose: () => void; /** Called once the server confirmed the message. */ onSent?: () => void }) {
  const s = useStore(); const qc = useQueryClient(); const uid = s.uid ?? "";
  const [search, setSearch] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [err, setErr] = useState("");
  // One stable key per logical send (account + post + recipient); a new key only after success
  const key = useRef<{ to: string; id: string } | null>(null);
  const q = useInfiniteQuery({
    queryKey: ["share-buddies", uid, postId], enabled: !!uid, initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data: post } = await supabase.from("freestyles").select("id,visibility").eq("id", postId).maybeSingle();
      if (!post || post.visibility !== "public") return { rows: [], total: 0 };
      return listRelations(uid, "buddies", pageParam);
    },
    getNextPageParam: (l, all) => (all.flatMap((p) => p.rows).length < l.total ? all.length : undefined),
  });
  const rows = (q.data?.pages ?? []).flatMap((p) => p.rows).filter((p) => p.id !== uid);
  const t = search.trim().toLowerCase().replace(/^@/, "");
  const shown = t ? rows.filter((p) => p.username.toLowerCase().includes(t) || p.display_name.toLowerCase().includes(t)) : rows;
  const send = async () => {
    if (!pick || status === "sending") return;
    if (!key.current || key.current.to !== pick) key.current = { to: pick, id: crypto.randomUUID() };
    const { to, id } = key.current;
    setStatus("sending"); setErr("");
    const { data, error } = await supabase.rpc("share_post_dm", { _to: to, _id: id, _post: postId });
    if (error || !(data as DmMessage[] | null)?.[0]) {
      setStatus("failed");
      if (error?.code === "42501" || error?.code === "P0002") { setErr("This buddy can't receive this post anymore."); key.current = null; setPick(null); void q.refetch(); }
      return;
    }
    key.current = null; setStatus("sent"); onSent?.();
    void qc.invalidateQueries({ queryKey: ["dm-inbox", uid] });
  };
  return (
    <Sheet onClose={() => status !== "sending" && onClose()} title="Send to a buddy">
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search your buddies" aria-label="Search your buddies" className="mb-3 w-full rounded-2xl bg-surface-2 px-4 py-3 text-base outline-none placeholder:text-muted-foreground" />
      <div className="max-h-[45dvh] space-y-1 overflow-y-auto overscroll-contain">
        {q.isPending && <p role="status" className="py-4 text-sm text-muted-foreground">Loading…</p>}
        {q.isError && <div role="alert" className="py-4"><p className="text-sm text-muted-foreground">Couldn't load your buddies.</p><Button variant="ghost" onClick={() => void q.refetch()}>Retry</Button></div>}
        {!q.isPending && !q.isError && !rows.length && <p className="py-4 text-sm text-muted-foreground">No buddies available for this post</p>}
        {shown.map((p) => (
          <button key={p.id} disabled={status === "sending"} onClick={() => { setPick(p.id); if (status !== "sending") setStatus("idle"); setErr(""); }} aria-pressed={pick === p.id}
            className={`press flex w-full items-center gap-3 rounded-2xl p-2 text-left ${pick === p.id ? "bg-primary/15 ring-1 ring-primary" : ""}`}>
            <Avatar name={p.display_name} photo={p.avatar_url} size={40} />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.display_name}</span><span className="block truncate text-xs text-muted-foreground">@{p.username}</span></span>
            {pick === p.id && <Check className="h-5 w-5 text-primary" />}
          </button>
        ))}
        {q.hasNextPage && !t && <Button variant="ghost" className="w-full" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{q.isFetchingNextPage ? "Loading…" : "Load more"}</Button>}
      </div>
      {err && <p role="alert" className="mt-2 text-sm text-primary">{err}</p>}
      <Button className="mt-3 w-full rounded-full" disabled={!pick || status === "sending" || status === "sent"} onClick={() => void send()}>
        <Send className="h-4 w-4" />{status === "sending" ? "Sending…" : status === "sent" ? "Sent" : status === "failed" && pick ? "Couldn't send. Retry" : "Send"}
      </Button>
    </Sheet>
  );
}

/** Chat card for a shared post: reads the post through normal access rules every time; never stores a copy. */
export function SharedPostCard({ postId }: { postId: string }) {
  const s = useStore();
  const q = useQuery({
    queryKey: ["dm-post", s.uid, postId], refetchOnWindowFocus: true, staleTime: 15000,
    queryFn: async () => {
      const { data, error } = await supabase.from("freestyles").select("id,user_id,title,beat_key,audio_mime,visibility,cover_url").eq("id", postId).maybeSingle();
      if (error) throw error;
      if (!data || data.visibility !== "public") return null;
      const { data: a } = await supabase.from("profiles").select("username").eq("id", data.user_id).maybeSingle();
      return { ...data, author: a?.username ?? null };
    },
  });
  if (q.isPending) return <div className="mb-1 h-16 w-56 animate-pulse rounded-xl bg-background/30" />;
  if (q.isError) return <div className="mb-1 w-56 rounded-xl bg-background/30 p-3 text-xs"><p>Couldn't load post.</p><button onClick={() => void q.refetch()} className="font-semibold underline">Retry</button></div>;
  if (!q.data) return <div className="mb-1 w-56 rounded-xl bg-background/30 p-3 text-xs font-semibold opacity-80">Post unavailable</div>;
  const p = q.data; const b = BEATS.find((x) => x.id === p.beat_key); const vid = isVideoMime(p.audio_mime);
  return (
    <button onClick={() => { s.setPlaying(false); s.push(vid ? { k: "freels", startId: p.id } : { k: "post-feed", author: p.user_id, postId: p.id }); }} aria-label={`Open post ${p.title}`}
      className="press mb-1 flex w-56 items-center gap-2.5 rounded-xl bg-background/30 p-2 text-left">
      <span className="shrink-0 overflow-hidden rounded-lg"><Cover index={b ? beatIdx(b) + 3 : 0} title={b?.title ?? p.title} size={48} src={p.cover_url ?? b?.cover ?? null} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{p.title}</span>
        <span className="flex items-center gap-1 truncate text-[11px] opacity-80">{vid ? <Video className="h-3 w-3" /> : <Mic className="h-3 w-3" />}{p.author ? `@${p.author}` : "Post"}</span>
        <span className="block text-[11px] font-semibold underline">Open post</span>
      </span>
    </button>
  );
}
