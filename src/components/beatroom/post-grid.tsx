import { useEffect, useRef, useState } from "react";
import { Bookmark, Pencil, Mic, Pause, Play, RotateCcw, RotateCw, Video, Volume2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { BEATS, fmt, type Session } from "./data";
import { FREESTYLE_COLUMNS, toSession, type FreestyleRecord } from "./freestyle-record";
import { useFreestylePosts } from "./freestyle-posts";
import { freelThumb } from "./freels";
import { useThumbBackfill } from "./freel-thumb";
import { isVideoMime, recordingUrl } from "./recorder";
import { RecordingDownload } from "./recording-download";
import { useStore } from "./store";
import { PostActions, primePostStats } from "./post-interactions";
import { useQueryClient } from "@tanstack/react-query";
import { Avatar, Cover, Modal, Sheet, Screen, Wave, beatIdx } from "./ui";

/** Flattened index of a post inside loaded pages, "more" when later pages may hold it, "missing" when it no longer exists. */
export function locatePost(pages: { id: string }[][], postId: string, hasMore: boolean): number | "more" | "missing" {
  let i = 0;
  for (const page of pages) for (const p of page) { if (p.id === postId) return i; i++; }
  return hasMore ? "more" : "missing";
}

/** Screen-reader label for a grid cell. */
export function postAriaLabel(post: Session, authorName: string): string {
  return `${post.title} — ${isVideoMime(post.mime) ? "Video" : "Audio"} post by @${authorName}, ${fmt(post.secs)}`;
}

/** Media engine shared by the single-post screen and the profile feed: re-reads the row, signs the URL, probes WebM duration. */
export function useSessionMedia(initial: Session) {
  const [x, setRecording] = useState(initial);
  const ref = useRef<HTMLVideoElement>(null);
  const isVid = isVideoMime(initial.mime);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(initial.secs);
  const [on, setOn] = useState(false);
  const [vol, setVol] = useState(80);
  const [drag, setDrag] = useState<number | null>(null);
  const [st, setSt] = useState<"loading" | "ready" | "none" | "error">(initial.audioPath ? "loading" : "none");
  const [attempt, setAttempt] = useState(0);
  const renewed = useRef(false);
  const resumeAt = useRef(0);
  const loadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let off = false;
    setSt("loading"); setOn(false);
    const a = ref.current;
    const timer = setTimeout(() => { if (!off) setSt("error"); }, 20000);
    loadTimer.current = timer;
    void (async () => {
      const { data, error } = await supabase.from("freestyles").select(FREESTYLE_COLUMNS).eq("id", initial.id).maybeSingle();
      if (off) return;
      if (error || !data?.audio_path) { setSt("error"); clearTimeout(timer); return; }
      const current = toSession(data as FreestyleRecord); setRecording(current);
      const url = await recordingUrl(data.audio_path);
      if (off) return;
      if (!url || !a) { setSt("error"); clearTimeout(timer); return; }
      a.src = url; a.load();
    })().catch(() => { if (!off) { setSt("error"); clearTimeout(timer); } });
    return () => { off = true; clearTimeout(timer); if (a) { a.pause(); a.removeAttribute("src"); a.load(); } };
  }, [initial.id, attempt]);
  useEffect(() => { if (ref.current) ref.current.volume = vol / 100; }, [vol]);
  // Browser-recorded WebM has no duration header: probe the end once so seeking works everywhere
  const onMeta = (a: HTMLMediaElement) => {
    if (loadTimer.current) clearTimeout(loadTimer.current);
    if (Number.isFinite(a.duration) && a.duration > 0) { setDur(a.duration); if (resumeAt.current > 0) a.currentTime = Math.min(resumeAt.current, a.duration - .05); setSt("ready"); return; }
    const fix = () => { a.removeEventListener("timeupdate", fix); if (Number.isFinite(a.duration) && a.duration > 0) setDur(a.duration); a.currentTime = 0; setSt("ready"); };
    a.addEventListener("timeupdate", fix); a.currentTime = 1e7;
  };
  const toggle = () => { const a = ref.current; if (!a || st !== "ready") return; if (a.paused) void a.play().catch(() => setSt("error")); else a.pause(); };
  const seekTo = (v: number) => { const a = ref.current; if (!a || st !== "ready") return; const to = Math.max(0, Math.min(dur - 0.05, v)); a.currentTime = to; setT(to); };
  const retry = () => { renewed.current = false; setAttempt((n) => n + 1); };
  const shown = drag ?? t;
  const pct = dur ? Math.min(100, (shown / dur) * 100) : 0;
  const media = { ref, preload: "auto", playsInline: true, onLoadedMetadata: (e: React.SyntheticEvent<HTMLVideoElement>) => onMeta(e.currentTarget), onDurationChange: (e: React.SyntheticEvent<HTMLVideoElement>) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setDur(d); },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLVideoElement>) => setT(e.currentTarget.currentTime), onPlay: (e: React.SyntheticEvent<HTMLVideoElement>) => { document.querySelectorAll("audio,video").forEach((node) => { if (node instanceof HTMLMediaElement && node !== e.currentTarget) node.pause(); }); setOn(true); }, onPause: () => setOn(false), onEnded: () => setOn(false), onError: () => { setOn(false); if (!renewed.current) { renewed.current = true; resumeAt.current = ref.current?.currentTime ?? 0; setAttempt((n) => n + 1); } else setSt("error"); } };
  return { x, ref, isVid, st, on, dur, vol, setVol, drag, setDrag, shown, pct, toggle, seekTo, retry, media };
}

type Media = ReturnType<typeof useSessionMedia>;

/** Video element or cover + wave for the current post. */
export function SessionMediaVisual({ m, size = 260, className = "" }: { m: Media; size?: number; className?: string }) {
  const b = BEATS.find((b) => b.id === m.x.beat);
  if (m.isVid) return <video {...m.media} {...(m.x.cover ? { poster: m.x.cover } : {})} onClick={m.toggle} className={`aspect-[9/16] max-h-[60dvh] w-auto max-w-full rounded-3xl bg-surface object-contain ${className}`} />;
  return (
    <div className={`relative ${className}`}>
      <Cover index={b ? beatIdx(b) + 3 : 0} title={b?.title ?? m.x.title} size={size} rounded="rounded-3xl" big src={m.x.cover ?? null} />
      <div className="absolute inset-x-0 bottom-4 flex justify-center"><Wave playing={m.on} bars={24} tall={32} /></div>
    </div>
  );
}

/** Seek bar, transport, volume and load/error states for the current post. */
export function SessionMediaControls({ m }: { m: Media }) {
  if (m.st === "none" || m.st === "error") return (
    <div className="mt-7 text-center">
      <p role="alert" className="text-sm text-muted-foreground">This freestyle is unavailable or couldn’t be loaded.</p>
      <Button variant="outline" className="mt-3" onClick={m.retry}>Try again</Button>
    </div>
  );
  return (
    <>
      <div className="relative mt-7 h-6 w-full">
        <div className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-full bg-surface-2" />
        <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary" style={{ width: `${m.pct}%` }} />
        <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground" style={{ left: `${m.pct}%` }} />
        <input type="range" aria-label="Seek" min={0} max={Math.max(1, m.dur)} step={0.1} value={m.shown} disabled={m.st !== "ready"}
          onChange={(e) => m.setDrag(Number(e.target.value))} onPointerUp={() => { if (m.drag !== null) { m.seekTo(m.drag); m.setDrag(null); } }} onKeyUp={() => { if (m.drag !== null) { m.seekTo(m.drag); m.setDrag(null); } }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </div>
      <div className="flex w-full justify-between text-xs tabular-nums text-muted-foreground"><span>{fmt(Math.floor(m.shown))}</span><span>{fmt(Math.round(m.dur))}</span></div>
      <div className="mt-4 flex items-center gap-8">
        <button aria-label="Back 10 seconds" onClick={() => m.seekTo(m.shown - 10)} className="press relative grid place-items-center"><RotateCcw className="h-7 w-7" /><span className="absolute text-[9px] font-bold">10</span></button>
        <button aria-label={m.on ? "Pause" : "Play"} disabled={m.st !== "ready"} onClick={m.toggle} className="press grid h-16 w-16 place-items-center rounded-full bg-primary disabled:opacity-50">{m.on ? <Pause className="h-7 w-7" fill="currentColor" /> : <Play className="h-7 w-7 translate-x-0.5" fill="currentColor" />}</button>
        <button aria-label="Forward 10 seconds" onClick={() => m.seekTo(m.shown + 10)} className="press relative grid place-items-center"><RotateCw className="h-7 w-7" /><span className="absolute text-[9px] font-bold">10</span></button>
      </div>
      {m.st === "loading" && <p className="mt-2 text-xs text-muted-foreground">Loading recording…</p>}
      <div className="mt-6 flex w-full items-center gap-3"><Volume2 className="h-5 w-5 text-muted-foreground" /><input type="range" aria-label="Volume" value={m.vol} onChange={(e) => m.setVol(Number(e.target.value))} className="flex-1 accent-[var(--purple)]" /></div>
    </>
  );
}

/** One square cell of the profile post grid. No media is loaded here. */
function GridCell({ post, authorName, onOpen }: { post: Session; authorName: string; onOpen: () => void }) {
  const b = BEATS.find((b) => b.id === post.beat);
  const vid = isVideoMime(post.mime);
  return (
    <button onClick={onOpen} data-post-id={post.id} aria-label={postAriaLabel(post, authorName)}
      className="press relative aspect-square w-full overflow-hidden rounded-lg border border-border bg-surface focus-visible:ring-2 focus-visible:ring-primary">
      <span className="absolute inset-0 [&>div]:h-full [&>div]:w-full [&>div]:rounded-none [&>div]:border-0">
        <Cover index={b ? beatIdx(b) + 3 : 0} title={b?.title ?? post.title} size="100%" src={post.cover ?? b?.cover ?? null} />
      </span>
      <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-background/70 backdrop-blur-sm">
        {vid ? <Video className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
      </span>
      <span className="absolute bottom-1.5 right-1.5 rounded-full bg-background/70 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums backdrop-blur-sm">{fmt(post.secs)}</span>
    </button>
  );
}

/** One vertical cell of a profile's Freels: a still image only (the same one the Home card shows), no media loaded. */
function FreelCell({ post, authorName, onOpen }: { post: Session; authorName: string; onOpen: () => void }) {
  const b = BEATS.find((b) => b.id === post.beat);
  const thumb = freelThumb(post);
  return (
    <button onClick={onOpen} data-post-id={post.id} data-freel-cell aria-label={postAriaLabel(post, authorName)}
      className="press relative aspect-[9/16] w-full overflow-hidden rounded-md bg-surface focus-visible:ring-2 focus-visible:ring-primary">
      {thumb ? <img src={thumb} alt="" draggable={false} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        : <span className="absolute inset-0 [&>div]:h-full [&>div]:w-full [&>div]:rounded-none [&>div]:border-0"><Cover index={b ? beatIdx(b) + 3 : 0} title={b?.title ?? post.title} size="100%" src={b?.cover ?? null} /></span>}
    </button>
  );
}

/** Three-column grid of a profile's public posts, newest first. Opens the vertical feed on the tapped post. */
export function PostGrid({ authorId, authorName }: { authorId: string; authorName: string }) {
  const s = useStore();
  const q = useFreestylePosts(s.uid, authorId);
  const posts = [...new Map((q.data?.pages.flat() ?? []).map((x) => [x.id, x])).values()];
  const freels = posts.filter((x) => isVideoMime(x.mime) && !!x.audioPath), audio = posts.filter((x) => !freels.includes(x));
  useThumbBackfill(freels, s.uid);
  return (
    <div data-post-grid>
      {q.isPending && <div role="status" aria-label="Loading posts" className="grid grid-cols-3 gap-1 sm:gap-1.5">{Array.from({ length: 6 }).map((_, i) => <span key={i} className="aspect-square animate-pulse rounded-lg bg-surface" />)}</div>}
      {q.isError && <div role="alert"><p className="text-sm text-muted-foreground">Couldn't load posts.</p><Button variant="ghost" onClick={() => void q.refetch()}>Try again</Button></div>}
      {!q.isPending && !q.isError && !posts.length && <p className="py-6 text-sm text-muted-foreground">No posts yet.</p>}
      {/* Freels: three equal vertical cells per row; a short last row keeps the same cell width. Tap opens the full-screen player. */}
      {freels.length > 0 && <section aria-label="Freels" data-freel-grid>
        {audio.length > 0 && <h3 className="pb-2 text-sm font-semibold text-muted-foreground">Freels</h3>}
        <div className="grid grid-cols-3 gap-1">
          {freels.map((x) => <FreelCell key={x.id} post={x} authorName={authorName} onOpen={() => { s.setPlaying(false); s.push({ k: "freels", startId: x.id }); }} />)}
        </div>
      </section>}
      {audio.length > 0 && <section aria-label="Audio posts" className={freels.length ? "pt-5" : ""}>
        {freels.length > 0 && <h3 className="pb-2 text-sm font-semibold text-muted-foreground">Audio</h3>}
        <div className="grid grid-cols-3 gap-1 sm:gap-1.5">
          {audio.map((x) => <GridCell key={x.id} post={x} authorName={authorName} onOpen={() => s.push({ k: "post-feed", author: authorId, postId: x.id })} />)}
        </div>
      </section>}
      {q.hasNextPage && <div className="pt-3"><Button variant="outline" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{q.isFetchingNextPage ? "Loading…" : "Load more"}</Button></div>}
    </div>
  );
}

/** Feed item: only the active post mounts the real media player; the rest are still covers with a Play overlay. */
function FeedItem({ post, active, onActivate }: { post: Session; active: boolean; onActivate: () => void }) {
  const s = useStore();
  const author = post.ownerId === s.uid ? { username: s.me.username, display_name: s.me.name, avatar_url: s.me.photo } : s.profiles.find((p) => p.id === post.ownerId);
  const b = BEATS.find((b) => b.id === post.beat);
  const vid = isVideoMime(post.mime);
  const mine = !!s.uid && post.ownerId === s.uid;
  const [confirm, setConfirm] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const openAuthor = () => { if (author) s.push(author.username === s.me.username ? { k: "user", name: author.username } : (s.real(author.username)?.profile.role === "producer" ? { k: "producer", name: author.username } : { k: "user", name: author.username })); };
  return (
    <article data-feed-post={post.id} className="border-b border-border py-5 first:pt-1">
      <header className="flex items-center gap-3 px-1">
        <button onClick={openAuthor} className="press flex min-w-0 flex-1 items-center gap-3 text-left">
          {author && <Avatar name={author.display_name} photo={author.avatar_url} size={40} />}
          <span className="min-w-0"><span className="block truncate text-sm font-semibold">{author ? `@${author.username}` : post.title}</span><span className="block text-[11px] text-muted-foreground">{post.date}</span></span>
        </button>
        <button onClick={() => s.toggleSaveSession(post.id)} aria-label="Save" className="press p-1"><Bookmark className={`h-5 w-5 ${s.savedSessions.has(post.id) ? "text-primary" : "text-muted-foreground"}`} fill={s.savedSessions.has(post.id) ? "currentColor" : "none"} /></button>
        <RecordingDownload recording={post} compact />
        {mine && <button onClick={() => setMenu(true)} aria-label="Edit post" className="press p-1 text-muted-foreground"><Pencil className="h-5 w-5" /></button>}
      {menu && <Sheet onClose={() => !busy && setMenu(false)} title="Edit post">
        <div className="space-y-2">
          <button disabled={busy} onClick={async () => { setBusy(true); const ok = await s.setSessionVisibility(post.id, "private"); setBusy(false); if (ok) setMenu(false); }} className="press w-full rounded-2xl bg-surface-2 py-3.5 font-semibold disabled:opacity-60">{busy ? "Updating…" : "Move to Saved (private)"}</button>
          <button disabled={busy} onClick={() => { setMenu(false); setConfirm(true); }} className="press w-full rounded-2xl border border-primary/50 bg-primary/10 py-3.5 font-semibold text-primary">Delete permanently</button>
        </div>
      </Sheet>}
      </header>
      {confirm && <Modal onClose={() => !busy && setConfirm(false)}>
        <h2 className="font-display text-xl font-bold">Delete this post?</h2>
        <p className="mt-2 text-sm text-muted-foreground">The post and its recording will be removed from your profile and from public feeds. This can't be undone.</p>
        <div className="mt-5 flex gap-2">
          <button disabled={busy} onClick={() => setConfirm(false)} className="press flex-1 rounded-full bg-surface-2 py-3.5 font-semibold">Cancel</button>
          <button disabled={busy} onClick={async () => { setBusy(true); const ok = await s.deleteSession(post.id); setBusy(false); if (ok) setConfirm(false); }} className="press flex-1 rounded-full bg-primary py-3.5 font-semibold text-primary-foreground disabled:opacity-60">{busy ? "Deleting…" : "Delete"}</button>
        </div>
      </Modal>}
      <h2 className="mt-3 break-words px-1 font-display text-lg font-bold">{post.title}</h2>
      <p className="mt-0.5 px-1 text-xs text-muted-foreground">{vid ? "Video" : "Audio"}{post.participants.length > 1 ? ` · ${post.participants.join(", ")}` : ""} · {b ? b.title : "Beat unavailable"}</p>
      {active ? <ActivePostPlayer post={post} /> : (
        <button onClick={onActivate} aria-label={`Play ${post.title}`} className="press relative mt-3 block w-full overflow-hidden rounded-2xl border border-border focus-visible:ring-2 focus-visible:ring-primary">
          <span className="block aspect-square w-full [&>div]:h-full [&>div]:w-full [&>div]:rounded-none [&>div]:border-0">
            <Cover index={b ? beatIdx(b) + 3 : 0} title={b?.title ?? post.title} size="100%" src={post.cover ?? b?.cover ?? null} />
          </span>
          <span className="absolute inset-0 grid place-items-center bg-background/30"><span className="grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground"><Play className="h-6 w-6 translate-x-0.5" fill="currentColor" /></span></span>
          <span className="absolute bottom-2 right-2 rounded-full bg-background/70 px-2 py-0.5 text-[11px] font-semibold tabular-nums backdrop-blur-sm">{fmt(post.secs)}</span>
        </button>
      )}
      <div className="mt-2"><PostActions id={post.id} /></div>
    </article>
  );
}

/** The mounted player for the feed's active post. */
function ActivePostPlayer({ post }: { post: Session }) {
  const m = useSessionMedia(post);
  return (
    <div className="mt-3 flex flex-col items-center">
      {!m.isVid && <audio {...m.media} ref={m.ref as unknown as React.Ref<HTMLAudioElement>} className="hidden" />}
      <SessionMediaVisual m={m} size={220} />
      <div className="flex w-full flex-col items-center"><SessionMediaControls m={m} /></div>
    </div>
  );
}

/** Vertical feed of one profile's public posts, opened exactly on the selected post. */
export function PostFeedScreen({ authorId, postId }: { authorId: string; postId: string }) {
  const s = useStore();
  const q = useFreestylePosts(s.uid, authorId);
  const posts = [...new Map((q.data?.pages.flat() ?? []).map((x) => [x.id, x])).values()];
  const [activeId, setActiveId] = useState(postId);
  const qc = useQueryClient();
  const idsKey = posts.map((x) => x.id).join(",");
  // One aggregated stats read per loaded page set
  useEffect(() => { if (idsKey) void primePostStats(qc, idsKey.split(",")); }, [idsKey, qc]);
  const positioned = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const authorProfile = authorId === s.uid ? { username: s.me.username } : s.profiles.find((p) => p.id === authorId);
  // Position on the selected post once loaded, fetching further pages until it is found.
  useEffect(() => {
    if (positioned.current) return;
    const loc = locatePost(q.data?.pages ?? [], postId, !!q.hasNextPage);
    if (loc === "more") { if (!q.isFetchingNextPage) void q.fetchNextPage(); return; }
    positioned.current = true;
    if (typeof loc === "number") requestAnimationFrame(() => document.querySelector(`[data-feed-post="${CSS.escape(postId)}"]`)?.scrollIntoView({ block: "start" }));
  }, [q.data, q.hasNextPage, q.isFetchingNextPage, postId, q.fetchNextPage]);
  // Load the next page when the end approaches.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const ob = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage(); }, { rootMargin: "600px" });
    ob.observe(el);
    return () => ob.disconnect();
  }, [q.hasNextPage, q.isFetchingNextPage, q.fetchNextPage]);
  const missing = positioned.current && !q.isPending && !posts.some((x) => x.id === postId);
  return (
    <Screen onBack={s.pop} title={authorProfile ? `@${authorProfile.username}` : "Posts"} sub="Public freestyles">
      <div className="mx-auto max-w-xl px-4 pb-40">
        {missing && <p role="alert" className="mb-2 rounded-2xl border border-primary/40 bg-primary/10 p-3 text-sm font-semibold text-primary">This post is no longer available. You can keep browsing the other posts.</p>}
        {q.isPending && <p role="status" className="py-6 text-sm text-muted-foreground">Loading posts…</p>}
        {q.isError && <div role="alert" className="py-6"><p className="text-sm text-muted-foreground">Couldn't load posts.</p><Button variant="ghost" onClick={() => void q.refetch()}>Try again</Button></div>}
        {!q.isPending && !q.isError && !posts.length && <p className="py-6 text-sm text-muted-foreground">No posts yet.</p>}
        {posts.map((x) => <FeedItem key={x.id} post={x} active={x.id === activeId} onActivate={() => { s.setPlaying(false); setActiveId(x.id); }} />)}
        <div ref={sentinel} className="h-1" />
        {q.hasNextPage && <div className="py-4"><Button variant="outline" className="w-full" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{q.isFetchingNextPage ? "Loading…" : "Load more"}</Button></div>}
      </div>
    </Screen>
  );
}
