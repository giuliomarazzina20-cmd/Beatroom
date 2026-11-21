import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Eye, Loader2, Pause, Play, Trash2, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Avatar } from "./ui";
import { useStore } from "./store";
import { otherMicActive } from "./mic-registry";
import { checkStory, deleteStory, firstStory, loadStoryFile, nextStory, recordStoryView, storyKey, storyPage, storyRemaining, storyViewers, STORY_PHOTO_SECONDS, STORY_RECHECK_MS, type Story } from "./stories";

/** Profile-only surface: no indicator can be built from unauthorized stories. */
export function StoryAvatar({ owner, name, username, photo, size, className = "", onEmpty }: { owner: string; name: string; username: string; photo: string | null; size: number; className?: string; onEmpty?: () => void }) {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(!!entry?.isIntersecting));
    observer.observe(el); return () => observer.disconnect();
  }, []);
  useEffect(() => { setOpen(false); }, [s.uid]);
  const query = useQuery({ queryKey: storyKey(s.uid, owner), queryFn: () => storyPage(owner), enabled: !!s.uid && visible, staleTime: 0, refetchInterval: visible && !open ? 30000 : false, refetchIntervalInBackground: false });
  const has = !query.isError && !!query.data?.total;
  const unseen = !!query.data?.unseen;
  const avatar = <Avatar name={name} photo={photo} size={size} className="ring-0" />;
  return <div ref={ref} className={`shrink-0 ${className}`}>
    {has || onEmpty ? <Button variant="ghost" className={`h-auto rounded-full p-1 ${has ? unseen ? "ring-2 ring-primary" : "ring-2 ring-muted-foreground" : ""}`} aria-label={has ? `${unseen ? "Unseen stories" : "Viewed stories"} by @${username}` : "Edit avatar"} onClick={() => {
      if (!has) { onEmpty?.(); return; }
      if (otherMicActive()) { s.toast("Finish your recording or call before viewing stories."); return; }
      s.setPlaying(false); document.querySelectorAll("audio,video").forEach(el => { if (el instanceof HTMLMediaElement) el.pause(); }); setOpen(true);
    }}>{avatar}</Button> : avatar}
    {open && <StoryViewer key={`${s.uid}:${owner}`} owner={owner} username={username} name={name} photo={photo} onClose={() => setOpen(false)} />}
  </div>;
}

export function StoryViewer({ owner, username, name, photo, onClose, storyId }: { owner: string; username: string; name: string; photo: string | null; onClose: () => void; storyId?: string }) {
  const s = useStore();
  const client = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [viewers, setViewers] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const lock = useRef(false);
  const previous = useRef<Story[]>([]);
  const pages = useInfiniteQuery({ queryKey: ["stories-sequence", s.uid, owner], initialPageParam: null as Story | null,
    queryFn: ({ pageParam }) => storyPage(owner, pageParam ?? undefined),
    getNextPageParam: (last) => last.items.length === 50 ? last.items.at(-1) : undefined,
    staleTime: 0, refetchOnMount: "always", refetchInterval: 30000, refetchIntervalInBackground: false });
  const items = pages.data?.pages.flatMap(p => p.items).filter((p,i,a) => a.findIndex(x => x.id === p.id) === i) ?? [];
  const story = items.find(p => p.id === selected);
  const own = owner === s.uid;
  const refresh = () => { void client.invalidateQueries({ queryKey: storyKey(s.uid,owner) }); void pages.refetch(); };
  useEffect(() => {
    if (pages.isFetching || pages.isError) return;
    if (!selected) {
      const initial = storyId ? items.find(p => p.id === storyId)?.id : items.find(p => !p.seen)?.id;
      if (!initial && pages.hasNextPage) { void pages.fetchNextPage(); return; }
      setSelected(initial ?? firstStory(items,storyId));
    } else if (!story && !storyId) {
      const next = nextStory(previous.current,selected,1);
      setSelected(items.find(p => p.id === next)?.id ?? items[0]?.id ?? null);
    }
    previous.current = items;
  }, [pages.data, pages.isFetching, pages.isError, selected]); // eslint-disable-line react-hooks/exhaustive-deps
  const move = (direction: 1 | -1) => {
    if (!selected) return;
    const id = nextStory(items,selected,direction);
    if (id) { setSelected(id); setPaused(false); }
    else if (direction === 1 && pages.hasNextPage) { const current = selected; void pages.fetchNextPage().then(result => { const all = result.data?.pages.flatMap(p => p.items) ?? []; const next = nextStory(all,current,1); if (next) { setSelected(next);setPaused(false); } }); }
    else if (direction === 1) onClose();
  };
  const remove = async () => {
    if (!story || lock.current) return;
    const id = story.id; lock.current = true; setBusy(true); setDeleteError(null);
    try { await deleteStory(id); setConfirm(false); setViewers(false); setPaused(false); refresh(); const next = nextStory(items,id,1) ?? nextStory(items,id,-1); if (next) setSelected(next); else onClose(); }
    catch(e) { setDeleteError(e instanceof Error ? e.message : "Couldn't confirm deletion. Retry."); refresh(); }
    finally { lock.current = false; setBusy(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent data-story-viewer aria-describedby={undefined} className="story-viewer fixed inset-0 left-0 top-0 z-[70] flex h-[100dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 border-0 bg-background p-0 sm:rounded-none" onEscapeKeyDown={e => { if (confirm || viewers) e.preventDefault(); }} onKeyDown={e => {
      if (confirm || viewers || e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") { e.preventDefault(); move(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
      if (e.key === " " && e.target === e.currentTarget) { e.preventDefault(); setPaused(p => !p); }
    }}>
      <DialogTitle className="sr-only">Stories by @{username}</DialogTitle>
      <header className="mx-auto w-full max-w-xl shrink-0 px-4 pb-2 pt-[max(12px,env(safe-area-inset-top))]">
        <div className="mb-3 flex gap-1" aria-label="Story sequence">
          {items.map(p => <div key={p.id} className={`h-1 min-w-0 flex-1 rounded-full ${p.id === selected ? "bg-primary" : p.seen ? "bg-muted-foreground" : "bg-surface-2"}`} />)}
        </div>
        <div className="flex items-center gap-3 pr-12"><Avatar name={name} photo={photo} size={36} /><div className="min-w-0"><p className="truncate text-sm font-semibold">@{username}</p><p className="text-xs text-muted-foreground">{story ? new Date(story.published_at).toLocaleString([], {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}) : ""}</p></div></div>
      </header>
      {pages.isError ? <div role="alert" className="grid flex-1 place-content-center gap-4 p-6 text-center"><p>Couldn't load stories.</p><Button onClick={() => void pages.refetch()}>Retry</Button></div>
        : story ? <StoryMedia key={story.id} story={story} paused={paused || confirm || viewers} covered={confirm || viewers} onPaused={setPaused} onNext={() => move(1)} onUnavailable={() => { refresh(); }} onSeen={refresh} />
        : <div role="status" className="grid flex-1 place-items-center">{pages.isFetching ? <Loader2 className="animate-spin" /> : "Story unavailable"}</div>}
      <footer className="mx-auto flex w-full max-w-xl shrink-0 items-center justify-between gap-2 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
        <Button variant="secondary" size="icon" aria-label="Previous story" title="Previous story" disabled={!selected || !nextStory(items,selected,-1)} onClick={() => move(-1)}><ChevronLeft /></Button>
        {own && story && <div className="flex items-center gap-2"><Button variant="secondary" onClick={() => setViewers(true)}><Eye className="mr-2 h-4 w-4" />Viewers</Button><Button variant="secondary" size="icon" aria-label="Delete story" title="Delete story" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" /></Button></div>}
        <Button variant="secondary" size="icon" aria-label="Next story" title="Next story" disabled={!story} onClick={() => move(1)}><ChevronRight /></Button>
      </footer>
      <Dialog open={confirm} onOpenChange={v => { if (!busy) setConfirm(v); }}><DialogContent className="z-[80]" aria-describedby={undefined}><DialogTitle>Delete this story?</DialogTitle>{deleteError && <p role="alert" className="text-sm text-destructive">{deleteError}</p>}<div className="flex gap-2"><Button className="flex-1" variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>Cancel</Button><Button className="flex-1" variant="destructive" disabled={busy} onClick={() => void remove()}>{busy ? "Deleting…" : "Delete"}</Button></div></DialogContent></Dialog>
      {viewers && story && <Viewers storyId={story.id} onClose={() => setViewers(false)} />}
    </DialogContent>
  </Dialog>;
}

function Viewers({ storyId, onClose }: { storyId: string; onClose: () => void }) {
  const s = useStore();
  const query = useInfiniteQuery({ queryKey: ["stories-viewers",s.uid,storyId], initialPageParam: 0, queryFn: ({pageParam}) => storyViewers(storyId,pageParam), getNextPageParam: (last, all) => all.reduce((n,p) => n+p.items.length,0) < last.total ? all.reduce((n,p) => n+p.items.length,0) : undefined, staleTime: 0 });
  return <Dialog open onOpenChange={open => !open && onClose()}><DialogContent className="z-[80] max-h-[80dvh] overflow-y-auto" aria-describedby={undefined}><DialogTitle>Viewers{query.data ? ` · ${query.data.pages[0]?.total ?? 0}` : ""}</DialogTitle>
    {query.isPending ? <p role="status">Loading viewers…</p> : query.isError ? <div role="alert"><p>Couldn't load viewers.</p><Button onClick={() => void query.refetch()}>Retry</Button></div> : <>
      {query.data.pages[0]?.total === 0 && <p className="text-muted-foreground">No views yet</p>}
      {query.data.pages.flatMap(p => p.items).map(p => <div key={p.viewer_id} className="flex items-center gap-3 py-2"><Avatar name={p.display_name} photo={p.avatar_url} size={40} /><div className="min-w-0"><p className="truncate text-sm font-semibold">@{p.username}</p><p className="text-xs text-muted-foreground">{new Date(p.viewed_at).toLocaleString()}</p></div></div>)}
      {query.hasNextPage && <Button variant="secondary" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>Load more</Button>}
    </>}
  </DialogContent></Dialog>;
}

function StoryMedia({ story, paused, covered, onPaused, onNext, onUnavailable, onSeen }: { story: Story; paused: boolean; covered: boolean; onPaused: (p: boolean) => void; onNext: () => void; onUnavailable: () => void; onSeen: () => void }) {
  const s = useStore();
  const [src,setSrc] = useState<string | null>(null), [error,setError] = useState<string | null>(null), [viewError,setViewError] = useState(false), [loaded,setLoaded] = useState(false), [foreground,setForeground] = useState(() => document.visibilityState === "visible"), [playing,setPlaying] = useState(false), [muted,setMuted] = useState(true), [progress,setProgress] = useState(0), [attempt,setAttempt] = useState(0);
  const video = useRef<HTMLVideoElement>(null), mounted = useRef(false), viewLock = useRef(false), confirmed = useRef(story.seen), presented = useRef(false), elapsed = useRef(0), progressRef = useRef<HTMLProgressElement>(null);
  const callbacks = useRef({onNext,onUnavailable,onSeen}); callbacks.current = {onNext,onUnavailable,onSeen};
  const viewing = foreground && !error && !covered;
  const mark = async () => {
    if (!mounted.current || !presented.current || document.visibilityState !== "visible" || confirmed.current || viewLock.current) return;
    viewLock.current = true;
    try { await recordStoryView(story.id); if (mounted.current) { confirmed.current = true; setViewError(false); callbacks.current.onSeen(); } }
    catch { if (mounted.current) setViewError(true); }
    finally { viewLock.current = false; }
  };
  useEffect(() => {
    const change = () => { if (document.visibilityState !== "visible") video.current?.pause(); setForeground(document.visibilityState === "visible"); };
    const hide = () => { video.current?.pause(); setForeground(false); };
    document.addEventListener("visibilitychange",change); window.addEventListener("pagehide",hide); window.addEventListener("pageshow",change);
    return () => { document.removeEventListener("visibilitychange",change); window.removeEventListener("pagehide",hide); window.removeEventListener("pageshow",change); };
  }, []);
  useEffect(() => {
    mounted.current = true;
    if (!foreground) { setSrc(null); setLoaded(false); setPlaying(false); return () => { mounted.current=false; }; }
    const controller = new AbortController(); let url: string | null = null, expired: ReturnType<typeof setTimeout> | undefined, stopped=false, checking=false;
    const a = video.current;
    setSrc(null); setError(null); setLoaded(false); setPlaying(false);
    const unavailable = (message: string) => {
      if (stopped) return;
      const current = video.current; current?.pause(); if (current) { current.removeAttribute("src"); current.load(); }
      setSrc(null); setLoaded(false); setPlaying(false); setError(message);
      if (url) { URL.revokeObjectURL(url); url=null; }
      if (message === "Story unavailable") callbacks.current.onUnavailable();
    };
    const verify = async () => {
      if (checking || stopped) return false; checking=true;
      try {
        const started = performance.now();
        const status = await checkStory(story.id); if (stopped) return false;
        if (!status.story) { unavailable("Story unavailable"); return false; }
        clearTimeout(expired);
        const remaining = Math.max(0,storyRemaining(status.story.expires_at,status.server_now) - (performance.now() - started));
        expired=setTimeout(() => unavailable("Story unavailable"),remaining);
        return remaining>0;
      } catch { if (!stopped) unavailable("Couldn't verify access. Retry."); return false; }
      finally { checking=false; }
    };
    void (async () => {
      if (!await verify()) return;
      const blob = await loadStoryFile(story.id,controller.signal);
      if (stopped || !await verify()) return;
      url=URL.createObjectURL(blob); setSrc(url);
    })().catch(e => { if (!stopped) unavailable(e instanceof Error ? e.message : "Couldn't load media. Retry."); });
    const poll = setInterval(() => { void verify(); },STORY_RECHECK_MS);
    return () => { stopped=true; mounted.current=false; controller.abort(); clearTimeout(expired); clearInterval(poll); const current=video.current ?? a; current?.pause(); if (current) { current.removeAttribute("src"); current.load(); } if (url) URL.revokeObjectURL(url); };
  }, [story.id,foreground,attempt,s.uid]);
  useEffect(() => {
    const a = video.current;
    if (!a || !src || !viewing || paused) { a?.pause(); return; }
    void a.play().catch(() => { if (mounted.current) { onPaused(true); setPlaying(false); } });
  }, [src,paused,viewing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (story.kind !== "photo" || !loaded || !viewing) return;
    let frame=0, last=performance.now(), presentationFrames=0, ended=false;
    const tick = (now: number) => {
      if (document.visibilityState !== "visible") return;
      if (++presentationFrames===2) { presented.current=true; void mark(); }
      if (!paused) elapsed.current+=Math.min(250,now-last);
      last=now;
      if (progressRef.current) progressRef.current.value=Math.min(1,elapsed.current/(STORY_PHOTO_SECONDS*1000));
      if (elapsed.current>=STORY_PHOTO_SECONDS*1000 && !ended) { ended=true; callbacks.current.onNext(); return; }
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [story.kind,loaded,viewing,paused]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const a=video.current;
    if (!a || !playing || !viewing || paused || typeof a.requestVideoFrameCallback !== "function") return;
    const frame=a.requestVideoFrameCallback(() => { if (mounted.current && document.visibilityState === "visible") { presented.current=true; void mark(); } });
    return () => a.cancelVideoFrameCallback(frame);
  }, [playing,viewing,paused]); // eslint-disable-line react-hooks/exhaustive-deps
  const mediaError = () => { video.current?.pause(); setPlaying(false); setSrc(null); setError("This media couldn't be played. Retry."); };
  return <main className="relative mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
    <progress ref={progressRef} aria-label="Story progress" max={1} value={story.kind === "video" ? progress : 0} className="story-progress mx-4 h-1 shrink-0" />
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
      {!foreground ? <p role="status">Playback paused</p> : error ? <div role="alert" className="space-y-4 p-6 text-center"><p>{error}</p>{error !== "Story unavailable" && <Button onClick={() => setAttempt(n=>n+1)}>Retry</Button>}</div>
        : !src ? <Loader2 aria-label="Loading story" className="h-7 w-7 animate-spin text-muted-foreground" />
        : story.kind === "photo" ? <img src={src} alt={`Story by @${s.profiles.find(p=>p.id===story.owner_id)?.username ?? s.me.username}`} onLoad={() => setLoaded(true)} onError={mediaError} className="h-full w-full object-contain" />
        : <video ref={video} src={src} playsInline muted={muted} preload="auto" className="h-full w-full object-contain" onPlaying={() => { document.querySelectorAll("audio,video").forEach(el=> {if(el instanceof HTMLMediaElement && el!==video.current) el.pause();}); setPlaying(true);setLoaded(true); }} onPause={() => setPlaying(false)} onWaiting={() => setPlaying(false)} onEnded={() => {if (viewing && !paused) callbacks.current.onNext();}} onError={mediaError} onTimeUpdate={e=> { const a=e.currentTarget; if (Number.isFinite(a.duration)&&a.duration>0) setProgress(a.currentTime/a.duration); if (!a.paused && a.currentTime>0 && a.readyState>=2 && viewing && document.visibilityState==="visible" && typeof a.requestVideoFrameCallback!=="function") {presented.current=true;void mark();} }} />}
    </div>
    {src && !error && <div className="flex shrink-0 items-center justify-center gap-3 pt-3"><Button variant="secondary" size="icon" aria-label={paused || (story.kind==="video"&&!playing) ? "Play story" : "Pause story"} title={paused ? "Play story" : "Pause story"} onClick={() => {const pause=story.kind==="video" ? playing : !paused;onPaused(pause); if (!pause) void video.current?.play().catch(()=>onPaused(true));}}>{paused || (story.kind==="video"&&!playing) ? <Play /> : <Pause />}</Button>{story.kind==="video" && <Button variant="secondary" size="icon" aria-label={muted?"Unmute story":"Mute story"} title={muted?"Unmute story":"Mute story"} onClick={()=>setMuted(v=>!v)}>{muted?<VolumeX />:<Volume2 />}</Button>}</div>}
    {viewError && <div role="alert" className="flex shrink-0 items-center justify-center gap-2 pt-2 text-xs text-muted-foreground"><span>Viewed state not saved.</span><Button size="sm" variant="secondary" onClick={()=>void mark()}>Retry</Button></div>}
  </main>;
}