import { SharePostButton } from "./dm-post-share";
import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Heart, Loader2, MessageCircle, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useStore } from "./store";
import { Avatar, Sheet } from "./ui";

export type PostStats = { likes: number; comments: number; liked: boolean };
export const COMMENT_MAX = 1000;
export const COMMENTS_PAGE = 30;
const statsKey = (id: string) => ["post-stats", id] as const;

/** One aggregated read; posts missing from the result are inaccessible or deleted (null). */
export async function fetchPostStats(ids: string[]): Promise<Map<string, PostStats>> {
  const { data, error } = await supabase.rpc("freestyle_stats", { _ids: ids });
  if (error) throw error;
  return new Map((data ?? []).map((r) => [r.freestyle_id, { likes: r.likes, comments: r.comments, liked: r.liked }]));
}
/** Seed every post's stats cache from one aggregated read (feed). */
export async function primePostStats(qc: QueryClient, ids: string[]) {
  const todo = ids.filter((id) => qc.getQueryData(statsKey(id)) === undefined);
  if (!todo.length) return;
  try { const m = await fetchPostStats(todo); for (const id of todo) qc.setQueryData(statsKey(id), m.get(id) ?? null); } catch { /* individual queries will retry */ }
}
export function usePostStats(id: string) {
  return useQuery({ queryKey: statsKey(id), queryFn: async () => (await fetchPostStats([id])).get(id) ?? null, staleTime: 15_000, refetchOnWindowFocus: true });
}

/** Valid comment body after trimming, or null. */
export function cleanComment(text: string): string | null {
  const t = text.trim();
  return t && t.length <= COMMENT_MAX ? t : null;
}
/** Optimistic like count, never negative. */
export function applyLike(st: PostStats, liked: boolean): PostStats {
  if (st.liked === liked) return st;
  return { ...st, liked, likes: Math.max(0, st.likes + (liked ? 1 : -1)) };
}

/** Desired-state likes, serialized per post: the latest tap always wins and stale responses never overwrite it. */
const likeFlight = new Map<string, { desired: boolean; running: boolean }>();
async function sendLike(qc: QueryClient, id: string, toast: (m: string) => void) {
  const f = likeFlight.get(id)!;
  if (f.running) return;
  f.running = true;
  try {
    for (let tries = 0; ; ) {
      const want = f.desired;
      const { data, error } = await supabase.rpc("set_freestyle_like", { _id: id, _liked: want });
      if (error) {
        if (error.code === "P0002") { qc.setQueryData(statsKey(id), null); toast("This post is no longer available"); return; }
        if (++tries < 2) continue; // idempotent: safe to repeat after an uncertain failure
        toast("Couldn't update like. Try again.");
        void qc.invalidateQueries({ queryKey: statsKey(id) });
        return;
      }
      if (f.desired !== want) continue; // user changed their mind meanwhile
      const r = data?.[0];
      if (r) qc.setQueryData<PostStats | null>(statsKey(id), (o) => (o ? { ...o, likes: r.likes, liked: r.liked } : o));
      return;
    }
  } finally { f.running = false; }
}

/** Optimistic like for one post: state plus the tap that flips it. Shared by every like control. */
export function useLikeToggle(id: string, onSettled?: (liked: boolean) => void) {
  const s = useStore(); const qc = useQueryClient(); const q = usePostStats(id);
  const st = q.data;
  /** Returns the like state the tap asked for, or null when the post has no usable state yet. */
  const tap = (): boolean | null => {
    if (!st) return null;
    const want = !st.liked;
    qc.setQueryData(statsKey(id), applyLike(st, want));
    const f = likeFlight.get(id) ?? { desired: want, running: false };
    f.desired = want; likeFlight.set(id, f);
    // Reported only by the request that really settled the latest choice.
    void sendLike(qc, id, s.toast).then(() => { if (!f.running && f.desired === want) onSettled?.(want); });
    return want;
  };
  return { q, st, tap };
}

export function LikeButton({ id, big }: { id: string; big?: boolean | undefined }) {
  const { q, st, tap } = useLikeToggle(id);
  const sz = big ? "h-6 w-6" : "h-5 w-5";
  return (
    <button onClick={tap} disabled={!st} aria-label={st?.liked ? "Unlike" : "Like"} aria-pressed={!!st?.liked} className="press flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-semibold disabled:opacity-50">
      <Heart className={`${sz} ${st?.liked ? "text-primary" : "text-foreground"}`} fill={st?.liked ? "currentColor" : "none"} />
      <span className="tabular-nums">{q.isError ? "–" : st ? st.likes : q.isPending ? "…" : "–"}</span>
    </button>
  );
}

export function CommentButton({ id, big }: { id: string; big?: boolean | undefined }) {
  const q = usePostStats(id); const [open, setOpen] = useState(false);
  const sz = big ? "h-6 w-6" : "h-5 w-5";
  return (
    <>
      <button onClick={() => setOpen(true)} disabled={q.data === null} aria-label="Comments" className="press flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-semibold disabled:opacity-50">
        <MessageCircle className={sz} /><span className="tabular-nums">{q.isError ? "–" : q.data ? q.data.comments : q.isPending ? "…" : "–"}</span>
      </button>
      {open && <CommentsSheet id={id} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Like + comment row, shared by the feed and the post detail. */
export function PostActions({ id, big }: { id: string; big?: boolean | undefined }) {
  const q = usePostStats(id);
  return (
    <div className="flex items-center gap-1">
      <LikeButton id={id} big={big} /><CommentButton id={id} big={big} />{q.data !== null && <SharePostButton postId={id} big={big} />}
      {q.data === null && <span className="text-xs text-muted-foreground">Post no longer available</span>}
      {q.isError && <button onClick={() => void q.refetch()} className="text-xs font-semibold text-primary">Retry</button>}
    </div>
  );
}

type CommentRow = { id: string; user_id: string; body: string; created_at: string };
const when = (iso: string) => {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 60) return "now"; if (d < 3600) return `${Math.floor(d / 60)}m`; if (d < 86400) return `${Math.floor(d / 3600)}h`;
  return new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric" });
};

function CommentsSheet({ id, onClose }: { id: string; onClose: () => void }) {
  return <Sheet onClose={onClose} title="Comments"><CommentsBody id={id} onClose={onClose} /></Sheet>;
}

/** Comment list + composer for one post. `fill` pins the composer to the bottom of a fixed-height panel. */
export function CommentsBody({ id, onClose, fill = false }: { id: string; onClose: () => void; fill?: boolean }) {
  const s = useStore(); const qc = useQueryClient();
  const stats = usePostStats(id);
  const q = useInfiniteQuery({
    queryKey: ["post-comments", id],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const from = pageParam * COMMENTS_PAGE;
      const { data, error } = await supabase.from("freestyle_comments").select("id,user_id,body,created_at").eq("freestyle_id", id)
        .order("created_at", { ascending: true }).order("id", { ascending: true }).range(from, from + COMMENTS_PAGE);
      if (error) throw error;
      const rows = (data ?? []) as CommentRow[];
      return { rows: rows.slice(0, COMMENTS_PAGE), more: rows.length > COMMENTS_PAGE };
    },
    getNextPageParam: (l, all) => (l.more ? all.length : undefined),
  });
  const rows = [...new Map((q.data?.pages ?? []).flatMap((p) => p.rows).map((r) => [r.id, r])).values()];
  const [text, setText] = useState("");
  // One stable key per logical send; kept across retries so a lost response never duplicates.
  const key = useRef<string>(crypto.randomUUID());
  const [phase, setPhase] = useState<"idle" | "sending" | "error">("idle");
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [delBusy, setDelBusy] = useState(false);
  const unavailable = stats.data === null;

  const refresh = () => { void qc.invalidateQueries({ queryKey: ["post-comments", id] }); void qc.invalidateQueries({ queryKey: statsKey(id) }); };
  const send = async () => {
    const body = cleanComment(text);
    if (!body || busy.current || unavailable || !s.uid) return;
    busy.current = true; setPhase("sending");
    const cid = key.current;
    const ins = await supabase.from("freestyle_comments").upsert({ id: cid, freestyle_id: id, user_id: s.uid, body }, { onConflict: "id", ignoreDuplicates: true });
    // Confirm by reading the row back: covers a lost response after a successful insert.
    const chk = await supabase.from("freestyle_comments").select("id").eq("id", cid).maybeSingle();
    busy.current = false;
    if (!alive.current) { if (chk.data) refresh(); return; }
    if (chk.data) { key.current = crypto.randomUUID(); setText(""); setPhase("idle"); refresh(); return; }
    setPhase("error");
    if (ins.error?.code === "42501") { void qc.invalidateQueries({ queryKey: statsKey(id) }); s.toast("You can't comment on this post"); }
  };
  const del = async (cid: string) => {
    setDelBusy(true);
    const { error } = await supabase.from("freestyle_comments").delete().eq("id", cid);
    setDelBusy(false);
    if (error) { s.toast("Couldn't delete comment. Try again."); return; }
    setConfirmDel(null); refresh(); // already-deleted rows simply re-read the true total
  };
  const openProfile = (username: string) => { onClose(); s.push({ k: "user", name: username }); };

  return (
    <div className={fill ? "flex min-h-full flex-col" : ""}>
      <div className={fill ? "flex-1" : ""}>
      {confirmDel && (
        <div role="dialog" aria-label="Delete comment" className="mb-4 rounded-2xl border border-border bg-background p-4">
          <p className="text-sm font-semibold">Delete this comment?</p>
          <div className="mt-3 flex gap-2"><Button variant="ghost" className="flex-1" onClick={() => setConfirmDel(null)}>Cancel</Button><Button variant="destructive" className="flex-1" disabled={delBusy} onClick={() => void del(confirmDel)}>{delBusy ? "Deleting…" : "Delete"}</Button></div>
        </div>
      )}
      {unavailable && <p role="alert" className="mb-3 rounded-2xl border border-primary/40 bg-primary/10 p-3 text-sm font-semibold text-primary">This post is no longer available.</p>}
      {!unavailable && <>
        {q.isPending && <p role="status" className="py-4 text-sm text-muted-foreground">Loading comments…</p>}
        {q.isError && !rows.length && <div role="alert" className="py-4"><p className="text-sm text-muted-foreground">Couldn't load comments.</p><Button variant="ghost" onClick={() => void q.refetch()}>Retry</Button></div>}
        {q.isSuccess && !rows.length && <p className="py-4 text-sm text-muted-foreground">No comments yet</p>}
        <ul className="space-y-4">
          {rows.map((c) => {
            const mine = c.user_id === s.uid;
            const a = mine ? { username: s.me.username, display_name: s.me.name, avatar_url: s.me.photo } : s.profiles.find((p) => p.id === c.user_id);
            return (
              <li key={c.id} className="flex gap-3">
                <button onClick={() => a && openProfile(a.username)} aria-label={a ? `Open @${a.username}` : "Profile"} className="press shrink-0"><Avatar name={a?.display_name ?? "?"} photo={a?.avatar_url ?? null} size={36} /></button>
                <div className="min-w-0 flex-1">
                  <p className="text-xs"><button onClick={() => a && openProfile(a.username)} className="font-semibold hover:underline">@{a?.username ?? "user"}</button> <span className="text-muted-foreground">· {when(c.created_at)}</span></p>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-sm [overflow-wrap:anywhere]">{c.body}</p>
                </div>
                {mine && <button onClick={() => setConfirmDel(c.id)} aria-label="Delete" className="press grid h-11 w-11 shrink-0 place-items-center text-muted-foreground"><Trash2 className="h-4 w-4" /></button>}
              </li>
            );
          })}
        </ul>
        {q.isFetchNextPageError && <div role="alert" className="pt-2"><p className="text-sm text-muted-foreground">Couldn't load more comments.</p><Button variant="ghost" onClick={() => void q.fetchNextPage()}>Retry</Button></div>}
        {q.hasNextPage && !q.isFetchNextPageError && <Button variant="outline" className="mt-3 w-full" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{q.isFetchingNextPage ? "Loading…" : "Load more"}</Button>}
      </>}
      </div>
      {!unavailable && <>
        <div className="sticky bottom-0 -mx-5 mt-4 border-t border-border bg-surface px-5 pt-3">
          <div className="flex items-end gap-2">
            <textarea value={text} onChange={(e) => { setText(e.target.value); if (phase === "error") setPhase("idle"); }} maxLength={COMMENT_MAX} rows={1} placeholder="Add a comment…" aria-label="Comment"
              className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-2xl bg-background px-4 py-3 text-base outline-none placeholder:text-muted-foreground" />
            <Button onClick={() => void send()} disabled={!cleanComment(text) || phase === "sending"} className="min-h-11 rounded-full px-5">
              {phase === "sending" ? <><Loader2 className="h-4 w-4 animate-spin" />Sending</> : phase === "error" ? "Retry" : "Send"}
            </Button>
          </div>
          {phase === "error" && <p role="alert" className="mt-1 text-xs text-primary">Not sent. Your text is kept — tap Retry.</p>}
          {text.length > COMMENT_MAX - 100 && <p className="mt-1 text-right text-[11px] text-muted-foreground">{text.length}/{COMMENT_MAX}</p>}
        </div>
      </>}
    </div>
  );
}
