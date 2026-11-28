import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Eye, Heart, Loader2, Play, Plus, Send, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Avatar } from "./ui";
import { StoryLayers } from "./story-canvas";
import { unlockStorySound, useStorySound } from "./story-sound";
import { BEATS } from "./data";
import { compositionSchema, emptyComposition, type StoryComposition } from "@/lib/story-composition";
import { useStore } from "./store";
import { otherMicActive } from "./mic-registry";
import { listRelations } from "./social";
import { checkStory, classifyGesture, deleteStory, firstStory, loadStoryFile, nextStory, recordStoryView, sendStoryDm, setStoryLike, storyKey, storyPage, storyRemaining, storyTray, storyViewers, trayKey, STORY_PHOTO_SECONDS, STORY_RECHECK_MS, type Story } from "./stories";

export type StoryOwner = { owner: string; username: string; name: string; photo: string | null };

function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 1 ? "now" : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h`;
}
function prepareOpen(s: ReturnType<typeof useStore>) {
  if (otherMicActive()) { s.toast("Finish your recording or call before viewing stories."); return false; }
  s.setPlaying(false); document.querySelectorAll("audio,video").forEach(el => { if (el instanceof HTMLMediaElement) el.pause(); });
  return true;
}

/** Profile-only surface: no indicator can be built from unauthorized stories. */
export function StoryAvatar({ owner, name, username, photo, size, className = "", onEmpty }: { owner: string; name: string; username: string; photo: string | null; size: number; className?: string; onEmpty?: () => void }) {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const audioContext = useRef<AudioContext | null>(null);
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
    {has || onEmpty ? <Button variant="ghost" className={`h-auto rounded-full p-1 ${has ? unseen ? "story-ring" : "ring-2 ring-muted-foreground/50" : ""}`} aria-label={has ? `${unseen ? "Unseen stories" : "Viewed stories"} by @${username}` : "Edit avatar"} onClick={() => {
      if (!has) { onEmpty?.(); return; }
      if (prepareOpen(s)) { audioContext.current = unlockStorySound(); setOpen(true); }
    }}>{avatar}</Button> : avatar}
    {open && <StoryViewer key={`${s.uid}:${owner}`} audioContext={audioContext.current} owners={[{ owner, username, name, photo }]} onClose={() => setOpen(false)} />}
  </div>;
}

/** Home row: you first, then followed accounts with stories you may see; unseen first. */
export function StoryTray() {
  const s = useStore();
  const [open, setOpen] = useState<number | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const q = useQuery({ queryKey: trayKey(s.uid), queryFn: storyTray, enabled: !!s.uid, staleTime: 15000, refetchInterval: open === null ? 30000 : false, refetchIntervalInBackground: false });
  useEffect(() => { setOpen(null); }, [s.uid]);
  if (!s.uid) return null;
  const rows = q.data ?? [];
  const mine = rows.find(r => r.owner_id === s.uid);
  const others = rows.filter(r => r.owner_id !== s.uid);
  const owners: StoryOwner[] = [...(mine ? [mine] : []), ...others].map(r => ({ owner: r.owner_id, username: r.username, name: r.display_name, photo: r.avatar_url }));
  const openAt = (i: number) => { if (prepareOpen(s)) { audioContext.current = unlockStorySound(); setOpen(i); } };
  return <section aria-label="Stories" className="mb-5">
    <div className="no-scrollbar flex items-start gap-3 overflow-x-auto overscroll-x-contain px-5 py-1 md:px-8 lg:px-1">
      <div className="flex w-[76px] shrink-0 flex-col items-center gap-1.5">
        <div className="relative aspect-square h-[74px] w-[74px] shrink-0">
          <Button variant="ghost" aria-label={mine ? "View your story" : "Add to your story"} onClick={() => mine ? openAt(0) : s.push({ k: "story-create" })} className={`press grid aspect-square h-full w-full place-items-center rounded-full p-[3px] hover:bg-transparent ${mine ? mine.unseen ? "story-ring" : "ring-2 ring-muted-foreground/50" : ""}`}>
            <span className="grid aspect-square h-[68px] w-[68px] place-items-center rounded-full bg-background p-[2px]"><Avatar name={s.me.name} photo={s.me.photo} size={64} className="ring-0" /></span>
          </Button>
          <Button aria-label="Add to your story" onClick={() => s.push({ k: "story-create" })} className="press absolute bottom-0 right-0 z-10 grid h-6 w-6 place-items-center rounded-full border-2 border-background p-0 shadow-none [&_svg]:size-3.5"><Plus strokeWidth={3} /></Button>
        </div>
        <span className="w-full truncate text-center text-[11px] text-foreground">Your story</span>
      </div>
      {q.isPending && Array.from({ length: 4 }, (_, i) => <div key={i} className="flex w-[76px] shrink-0 flex-col items-center gap-1.5"><div className="h-[74px] w-[74px] animate-pulse rounded-full bg-surface" /><div className="h-2.5 w-12 animate-pulse rounded bg-surface" /></div>)}
      {others.map((r, i) => <Button variant="ghost" key={r.owner_id} onClick={() => openAt(i + (mine ? 1 : 0))} aria-label={`${r.unseen ? "Unseen stories" : "Viewed stories"} by @${r.username}`} className="press flex h-auto w-[76px] shrink-0 flex-col items-center gap-1.5 rounded-none p-0 hover:bg-transparent">
        <span className={`grid aspect-square h-[74px] w-[74px] shrink-0 place-items-center rounded-full p-[3px] ${r.unseen ? "story-ring" : "ring-2 ring-muted-foreground/50"}`}><span className="grid aspect-square h-[68px] w-[68px] place-items-center rounded-full bg-background p-[2px]"><Avatar name={r.display_name} photo={r.avatar_url} size={64} className="ring-0" /></span></span>
        <span className={`w-full truncate text-center text-[11px] ${r.unseen ? "text-foreground" : "text-muted-foreground"}`}>{r.username}</span>
      </Button>)}
    </div>
    {open !== null && owners.length > 0 && <StoryViewer audioContext={audioContext.current} owners={owners} startIndex={open} onClose={() => { setOpen(null); void q.refetch(); }} />}
  </section>;
}

export function StoryViewer({ owners, startIndex = 0, storyId, onClose, audioContext }: { owners: StoryOwner[]; startIndex?: number; storyId?: string; onClose: () => void; audioContext?: AudioContext | null }) {
  const [index, setIndex] = useState(Math.min(startIndex, owners.length - 1));
  const [closing, setClosing] = useState(false);
  const [muted, setMuted] = useState(false);
  const closeLock = useRef(false), closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioCleanup = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [slide, setSlide] = useState<0 | 1 | -1>(0);
  const surface = useRef<HTMLDivElement>(null), backdrop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (audioCleanup.current) clearTimeout(audioCleanup.current);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      if (closeTimer.current) clearTimeout(closeTimer.current);
      // Effect replay is not a real viewer exit: retain the tap-unlocked context.
      audioCleanup.current = setTimeout(() => { if (audioContext && audioContext.state !== "closed") void audioContext.close(); }, 0);
    };
  }, [audioContext]);
  const close = () => {
    if (closeLock.current) return; closeLock.current = true; setClosing(true);
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 360;
    const el = surface.current;
    if (el) { el.style.transition = `transform ${duration}ms cubic-bezier(.22,.68,.25,1), border-radius ${duration}ms`; el.style.transform = "translateY(105%)"; el.style.borderRadius = "24px"; }
    if (backdrop.current) { backdrop.current.style.transition = `opacity ${duration}ms ease-out`; backdrop.current.style.opacity = "0"; }
    closeTimer.current = setTimeout(onClose, duration);
  };
  const go = (d: 1 | -1) => {
    const n = index + d;
    if (n < 0) return false;
    if (n >= owners.length) { close(); return true; }
    setSlide(d); setIndex(n); return true;
  };
  const o = owners[index];
  if (!o) return null;
  return createPortal(<div role="dialog" aria-modal="true" aria-label={`Stories by @${o.username}`} data-story-viewer className="fixed inset-0 z-[70]">
    <div ref={backdrop} className="absolute inset-0 bg-background" />
    <div ref={surface} className="absolute inset-0 overflow-hidden will-change-transform">
      <OwnerStories key={`${o.owner}:${index}`} owner={o} slide={slide} storyId={index === startIndex ? storyId : undefined} audioContext={audioContext} muted={muted} onMuted={setMuted} closing={closing} surface={surface} backdrop={backdrop} onClose={close} onOwner={go} />
    </div>
  </div>, document.body);
}

function OwnerStories({ owner: o, slide, storyId, surface, backdrop, onClose, onOwner, audioContext, muted, onMuted, closing }: { owner: StoryOwner; slide: 0 | 1 | -1; storyId?: string | undefined; surface: RefObject<HTMLDivElement | null>; backdrop: RefObject<HTMLDivElement | null>; onClose: () => void; onOwner: (d: 1 | -1) => boolean; audioContext: AudioContext | null | undefined; muted: boolean; onMuted: (m: boolean) => void; closing: boolean }) {
  const s = useStore();
  const client = useQueryClient();
  const owner = o.owner;
  const [selected, setSelected] = useState<string | null>(null);
  const [held, setHeld] = useState(false);
  const [restart, setRestart] = useState(0);
  const [autoPaused, setAutoPaused] = useState(false);
  const [viewers, setViewers] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [typing, setTyping] = useState(false);
  const [navigation, setNavigation] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const lock = useRef(false);
  const previous = useRef<Story[]>([]);
  const bar = useRef<HTMLDivElement>(null);
  const pages = useInfiniteQuery({ queryKey: ["stories-sequence", s.uid, owner], initialPageParam: null as Story | null,
    queryFn: ({ pageParam }) => storyPage(owner, pageParam ?? undefined),
    getNextPageParam: (last) => last.items.length === 50 ? last.items.at(-1) : undefined,
    staleTime: 0, refetchOnMount: "always", refetchInterval: 30000, refetchIntervalInBackground: false });
  const items = pages.data?.pages.flatMap(p => p.items).filter((p,i,a) => a.findIndex(x => x.id === p.id) === i) ?? [];
  const story = items.find(p => p.id === selected);
  const compositionQuery = useQuery({ queryKey: ["story-composition", s.uid, story?.id], enabled: !!story,
    queryFn: async () => { const { data, error } = await supabase.from("story_compositions").select("composition").eq("story_id", story?.id ?? "").maybeSingle(); if (error) throw error; return data ? compositionSchema.parse(data.composition) : emptyComposition(); } });
  const composition = compositionQuery.data ?? emptyComposition();
  const beat = composition.beat ? BEATS.find(b => b.id === `db:${composition.beat?.id}`) : null;
  const profile = () => { onClose(); s.push({ k: "user", name: o.username }); };
  const viewBeat = () => { if (!composition.beat) return; onClose(); s.push({ k: "beat", id: `db:${composition.beat.id}` }); };
  const own = owner === s.uid;
  const refresh = () => { void client.invalidateQueries({ queryKey: storyKey(s.uid,owner) }); void client.invalidateQueries({ queryKey: trayKey(s.uid) }); void pages.refetch(); };
  useEffect(() => {
    if (pages.isFetching || pages.isError) return;
    if (!selected) {
      const initial = storyId ? items.find(p => p.id === storyId)?.id : items.find(p => !p.seen)?.id;
      if (!initial && pages.hasNextPage) { void pages.fetchNextPage(); return; }
      const first = initial ?? firstStory(items,storyId);
      if (!first && !items.length && pages.isSuccess) { if (!onOwner(1)) onClose(); return; }
      setSelected(first);
    } else if (!story && !storyId) {
      const next = nextStory(previous.current,selected,1);
      setSelected(items.find(p => p.id === next)?.id ?? items[0]?.id ?? null);
    }
    previous.current = items;
  }, [pages.data, pages.isFetching, pages.isError, selected]); // eslint-disable-line react-hooks/exhaustive-deps
  const move = (direction: 1 | -1) => {
    if (!selected) return;
    const id = nextStory(items,selected,direction);
    if (id) { setSelected(id); setAutoPaused(false); }
    else if (direction === 1 && pages.hasNextPage) { const current = selected; void pages.fetchNextPage().then(result => { const all = result.data?.pages.flatMap(p => p.items) ?? []; const next = nextStory(all,current,1); if (next) setSelected(next); else onOwner(1); }); }
    else if (direction === 1) onOwner(1);
    else if (!onOwner(-1)) setRestart(n => n + 1);
  };
  const remove = async () => {
    if (!story || lock.current) return;
    const id = story.id; lock.current = true; setBusy(true); setDeleteError(null);
    try { await deleteStory(id); setConfirm(false); setViewers(false); refresh(); const next = nextStory(items,id,1) ?? nextStory(items,id,-1); if (next) setSelected(next); else onClose(); }
    catch(e) { setDeleteError(e instanceof Error ? e.message : "Couldn't confirm deletion. Retry."); refresh(); }
    finally { lock.current = false; setBusy(false); }
  };
  // Gesture surface: tap left/right, hold to pause, swipe horizontally between users, drag down to dismiss.
  const g = useRef<{ x: number; y: number; t: number; id: number; axis: "x" | "y" | null; hold: ReturnType<typeof setTimeout> | null } | null>(null);
  const overlay = viewers || confirm || sharing || typing || navigation || closing;
  const onDown = (e: React.PointerEvent) => {
    if (overlay || (e.target as HTMLElement).closest("[data-nogesture]")) return;
    g.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, axis: null, hold: setTimeout(() => setHeld(true), 180) };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const st = g.current; if (!st || st.id !== e.pointerId) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.axis && Math.hypot(dx, dy) > 10) { st.axis = Math.abs(dy) > Math.abs(dx) ? "y" : "x"; if (st.hold) clearTimeout(st.hold); setHeld(true); }
    const el = surface.current; if (!el) return;
    el.style.transition = "none";
    if (st.axis === "y" && dy > 0) {
      const p = Math.min(1, dy / 500);
      el.style.transform = `translateY(${dy}px)`; el.style.borderRadius = `${p * 24}px`;
      if (backdrop.current) backdrop.current.style.opacity = String(1 - p * .8);
    } else if (st.axis === "x") el.style.transform = `translateX(${dx * 0.9}px)`;
  };
  const reset = () => {
    const el = surface.current; if (!el) return;
    el.style.transition = "transform 260ms cubic-bezier(.2,.8,.2,1), border-radius 260ms"; el.style.transform = ""; el.style.borderRadius = "";
    if (backdrop.current) { backdrop.current.style.transition = "opacity 260ms"; backdrop.current.style.opacity = "1"; }
  };
  const onUp = (e: React.PointerEvent) => {
    const st = g.current; if (!st || st.id !== e.pointerId) return;
    g.current = null; if (st.hold) clearTimeout(st.hold); setHeld(false);
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    const kind = classifyGesture(dx, dy, performance.now() - st.t);
    if (kind === "close" && st.axis === "y") { onClose(); return; }
    if ((kind === "next-user" || kind === "prev-user") && st.axis === "x") {
      const d = kind === "next-user" ? 1 : -1;
      const el = surface.current;
      if (el) { el.style.transition = "transform 180ms ease-out"; el.style.transform = `translateX(${-d * 100}%)`; }
      setTimeout(() => { if (!onOwner(d)) reset(); }, 170);
      return;
    }
    reset();
    if (kind === "tap") { const rect = (e.currentTarget as HTMLElement).getBoundingClientRect(); move(e.clientX - rect.left < rect.width / 3 ? -1 : 1); }
  };
  useEffect(() => {
    const el = surface.current; if (!el) return;
    if (slide) { el.style.transition = "none"; el.style.transform = `translateX(${slide * 100}%)`; requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = "transform 220ms cubic-bezier(.2,.8,.2,1)"; el.style.transform = ""; })); }
    else reset();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (overlay || document.querySelector('[data-state="open"][role="dialog"]') || e.target instanceof HTMLInputElement) return;
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === " ") { e.preventDefault(); setAutoPaused(p => !p); }
    };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  });
  const currentIndex = items.findIndex(p => p.id === selected);
  return <div className="absolute inset-0 bg-background">
    <div className="relative mx-auto h-full w-full max-w-[min(100vw,calc(100dvh*9/16+120px))] lg:max-w-[min(480px,100vw)]">
      <div className="absolute inset-0 touch-none select-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { g.current = null; setHeld(false); reset(); }} onContextMenu={e => e.preventDefault()}>
        {pages.isError ? <div role="alert" data-nogesture className="grid h-full place-content-center gap-4 p-6 text-center"><p>Couldn't load stories.</p><Button onClick={() => void pages.refetch()}>Retry</Button></div>
          : story && compositionQuery.isError ? <div role="alert" data-nogesture className="grid h-full place-content-center gap-3 text-center"><p>Couldn't load story edits.</p><Button onClick={() => void compositionQuery.refetch()}>Retry</Button></div>
          : story && !compositionQuery.isPending ? <StoryMedia key={`${story.id}:${restart}`} audioContext={audioContext} muted={muted} onMuted={onMuted} story={story} composition={composition} onBeat={viewBeat} bar={bar} paused={held || autoPaused || overlay} covered={viewers || confirm || closing} onPaused={setAutoPaused} onNext={() => move(1)} onUnavailable={refresh} onSeen={refresh} />
          : <div role="status" className="grid h-full place-items-center">{pages.isFetching || !pages.isSuccess ? <Loader2 className="animate-spin" /> : "Story unavailable"}</div>}
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-background/70 to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-background/70 to-transparent" />
      <header className={`absolute inset-x-0 top-0 px-2.5 pt-[max(10px,env(safe-area-inset-top))] transition-opacity duration-200 ${held ? "opacity-0" : "opacity-100"}`}>
        <div className="flex gap-1" aria-label={`Story ${currentIndex + 1} of ${items.length}`}>
          {items.map((p, i) => <div key={p.id} className="h-[2.5px] min-w-0 flex-1 overflow-hidden rounded-full bg-foreground/30">
            {i < currentIndex ? <div className="h-full w-full bg-foreground" /> : i === currentIndex ? <div ref={bar} className="h-full w-0 bg-foreground" /> : null}
          </div>)}
        </div>
        <div className="mt-2.5 flex items-center gap-2.5 pl-1">
          <Button data-nogesture variant="ghost" className="h-auto shrink-0 rounded-full p-0" aria-label={`View profile @${o.username}`} onClick={e => { e.stopPropagation(); profile(); }}><Avatar name={o.name} photo={o.photo} size={32} className="ring-0" /></Button>
          <Button data-nogesture variant="ghost" className="h-auto min-w-0 flex-1 flex-col items-start gap-0 overflow-hidden rounded-none p-0 text-left" aria-label={composition.beat ? "Story profile and beat options" : `Open profile @${o.username}`} onClick={() => composition.beat ? setNavigation(true) : profile()}>
            <span className="block w-full truncate text-sm font-semibold">{own ? "Your story" : o.username}</span>
            {composition.beat && !composition.beat.artwork && <span className="story-attribution block w-full text-[11px] font-normal text-foreground/80"><span className="story-attribution-track"><span>{beat ? `${beat.title} - ${beat.producer}` : "Beat unavailable"}</span><span aria-hidden>{beat ? `${beat.title} - ${beat.producer}` : "Beat unavailable"}</span></span></span>}
          </Button>
          {story && <span className="shrink-0 text-sm text-foreground/60">{ago(story.published_at)}</span>}
          <Button data-nogesture variant="ghost" size="icon" aria-label="Close stories" onClick={onClose} className="press ml-auto h-10 w-10"><X className="h-7 w-7" strokeWidth={1.75} /></Button>
        </div>
      </header>
      <footer data-nogesture className={`absolute inset-x-0 bottom-0 px-3 pb-[max(14px,env(safe-area-inset-bottom))] pt-2 transition-opacity duration-200 ${held ? "opacity-0" : "opacity-100"}`}>
        {story && (own
          ? <div className="flex items-center justify-between">
              <button onClick={() => setViewers(true)} className="press flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold"><Eye className="h-5 w-5" />Viewers</button>
              <button aria-label="Delete story" onClick={() => setConfirm(true)} className="press grid h-10 w-10 place-items-center"><Trash2 className="h-5 w-5" /></button>
            </div>
          : <StoryActions key={story.id} story={story} owner={o} onTyping={setTyping} onShare={() => setSharing(true)} onLiked={liked => client.setQueryData(["stories-sequence", s.uid, owner], (d: typeof pages.data) => d && { ...d, pages: d.pages.map(p => ({ ...p, items: p.items.map(x => x.id === story.id ? { ...x, liked } : x) })) })} />)}
      </footer>
      {sharing && story && <ShareStory storyId={story.id} onClose={() => setSharing(false)} />}
    </div>
    <Dialog open={confirm} onOpenChange={v => { if (!busy) setConfirm(v); }}><DialogContent className="z-[80]" aria-describedby={undefined}><DialogTitle>Delete this story?</DialogTitle>{deleteError && <p role="alert" className="text-sm text-destructive">{deleteError}</p>}<div className="flex gap-2"><Button className="flex-1" variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>Cancel</Button><Button className="flex-1" variant="destructive" disabled={busy} onClick={() => void remove()}>{busy ? "Deleting…" : "Delete"}</Button></div></DialogContent></Dialog>
    {viewers && story && <Viewers storyId={story.id} onClose={() => setViewers(false)} />}
    <Dialog open={navigation} onOpenChange={setNavigation}><DialogContent className="z-[80]" aria-describedby={undefined} onEscapeKeyDown={e => { e.preventDefault(); e.stopPropagation(); setNavigation(false); }}><DialogTitle className="sr-only">Story navigation</DialogTitle><Button variant="ghost" onClick={viewBeat}>View beat</Button><Button variant="ghost" onClick={profile}>View profile</Button></DialogContent></Dialog>
  </div>;
}

function StoryActions({ story, owner, onTyping, onShare, onLiked }: { story: Story; owner: StoryOwner; onTyping: (t: boolean) => void; onShare: () => void; onLiked: (l: boolean) => void }) {
  const s = useStore();
  const [text, setText] = useState("");
  const [liked, setLiked] = useState(story.liked);
  const [sending, setSending] = useState(false);
  const key = useRef<{ text: string; id: string } | null>(null);
  const likeSeq = useRef(0);
  const toggleLike = async () => {
    const next = !liked, seq = ++likeSeq.current; setLiked(next);
    try { await setStoryLike(story.id, next); if (seq === likeSeq.current) onLiked(next); }
    catch (e) { if (seq === likeSeq.current) { setLiked(!next); s.toast(e instanceof Error ? e.message : "Couldn't save your like."); } }
  };
  const send = async () => {
    const body = text.trim(); if (!body || sending) return;
    if (!key.current || key.current.text !== body) key.current = { text: body, id: crypto.randomUUID() };
    setSending(true);
    try { await sendStoryDm(owner.owner, key.current.id, story.id, "story_reply", body); key.current = null; setText(""); (document.activeElement as HTMLElement | null)?.blur(); s.toast(`Reply sent to @${owner.username}`); }
    catch (e) { s.toast(e instanceof Error ? e.message : "Couldn't send. Retry."); }
    finally { setSending(false); }
  };
  return <form className="flex items-center gap-2" onSubmit={e => { e.preventDefault(); void send(); }}>
    <input value={text} onChange={e => setText(e.target.value)} onFocus={() => onTyping(true)} onBlur={() => onTyping(false)} maxLength={2000} enterKeyHint="send" placeholder="Send message…" aria-label={`Reply to @${owner.username}`}
      className="h-11 min-w-0 flex-1 rounded-full border border-foreground/60 bg-transparent px-4 text-base text-foreground outline-none placeholder:text-foreground/80 focus:border-foreground" />
    {text.trim()
      ? <button type="submit" disabled={sending} onMouseDown={e => e.preventDefault()} className="press px-2 text-sm font-semibold text-primary disabled:opacity-50">{sending ? "Sending…" : "Send"}</button>
      : <>
          <button type="button" aria-label={liked ? "Unlike story" : "Like story"} aria-pressed={liked} onClick={() => void toggleLike()} className="press grid h-11 w-11 place-items-center"><Heart className={`h-7 w-7 transition-transform ${liked ? "scale-110 fill-primary text-primary" : ""}`} strokeWidth={1.75} /></button>
          <button type="button" aria-label="Share story" onClick={onShare} className="press grid h-11 w-11 place-items-center"><Send className="h-6 w-6" strokeWidth={1.75} /></button>
        </>}
  </form>;
}

function ShareStory({ storyId, onClose }: { storyId: string; onClose: () => void }) {
  const s = useStore(); const uid = s.uid ?? "";
  const [search, setSearch] = useState("");
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const keys = useRef(new Map<string, string>());
  const q = useInfiniteQuery({ queryKey: ["share-buddies", uid, "story"], enabled: !!uid, initialPageParam: 0,
    queryFn: ({ pageParam }) => listRelations(uid, "buddies", pageParam),
    getNextPageParam: (l, all) => (all.flatMap(p => p.rows).length < l.total ? all.length : undefined) });
  const rows = (q.data?.pages ?? []).flatMap(p => p.rows).filter(p => p.id !== uid);
  const t = search.trim().toLowerCase().replace(/^@/, "");
  const shown = t ? rows.filter(p => p.username.toLowerCase().includes(t) || p.display_name.toLowerCase().includes(t)) : rows;
  const send = async (to: string) => {
    if (sending || sent.has(to)) return;
    const id = keys.current.get(to) ?? crypto.randomUUID(); keys.current.set(to, id);
    setSending(to); setErr("");
    try { await sendStoryDm(to, id, storyId, "story"); setSent(p => new Set(p).add(to)); keys.current.delete(to); }
    catch (e) { setErr(e instanceof Error ? e.message : "Couldn't send. Retry."); }
    finally { setSending(null); }
  };
  return <div data-nogesture className="absolute inset-0 z-10 flex items-end bg-background/60" onClick={onClose}>
    <div role="dialog" aria-label="Share story" className="w-full rounded-t-3xl border-t border-border bg-surface p-5 pb-[max(20px,env(safe-area-inset-bottom))] animate-sheet-up" onClick={e => e.stopPropagation()}>
      <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-muted-foreground/40" />
      <h2 className="mb-3 font-display text-xl font-bold">Share</h2>
      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search" aria-label="Search your buddies" className="mb-3 w-full rounded-2xl bg-surface-2 px-4 py-3 text-base outline-none placeholder:text-muted-foreground" />
      <div className="max-h-[42dvh] space-y-1 overflow-y-auto overscroll-contain">
        {q.isPending && <p role="status" className="py-4 text-sm text-muted-foreground">Loading…</p>}
        {q.isError && <div role="alert" className="py-4"><p className="text-sm text-muted-foreground">Couldn't load your buddies.</p><Button variant="ghost" onClick={() => void q.refetch()}>Retry</Button></div>}
        {!q.isPending && !q.isError && !rows.length && <p className="py-4 text-sm text-muted-foreground">You can share stories with your Buddies. You don't have any yet.</p>}
        {shown.map(p => <div key={p.id} className="flex items-center gap-3 rounded-2xl p-2">
          <Avatar name={p.display_name} photo={p.avatar_url} size={40} />
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.display_name}</span><span className="block truncate text-xs text-muted-foreground">@{p.username}</span></span>
          <Button size="sm" variant={sent.has(p.id) ? "secondary" : "default"} className="rounded-full" disabled={!!sending || sent.has(p.id)} onClick={() => void send(p.id)}>{sent.has(p.id) ? <><Check className="h-4 w-4" />Sent</> : sending === p.id ? "Sending…" : "Send"}</Button>
        </div>)}
        {q.hasNextPage && !t && <Button variant="ghost" className="w-full" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>Load more</Button>}
      </div>
      {err && <p role="alert" className="mt-2 text-sm text-primary">{err}</p>}
    </div>
  </div>;
}

/** Chat card for a shared story or story reply: re-reads the story under the reader's access each time. */
export function SharedStoryCard({ storyId, reply, mine }: { storyId: string; reply: boolean; mine: boolean }) {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const audioContext = useRef<AudioContext | null>(null);
  const q = useQuery({ queryKey: ["dm-story", s.uid, storyId], staleTime: 15000, refetchOnWindowFocus: true, queryFn: async () => {
    const { data, error } = await supabase.from("stories").select("id,owner_id,kind").eq("id", storyId).maybeSingle();
    if (error) throw error; if (!data) return null;
    const { data: p } = await supabase.from("profiles").select("id,username,display_name,avatar_url").eq("id", data.owner_id).maybeSingle();
    return p ? { ...data, profile: p } : null;
  } });
  const label = reply ? (mine ? "You replied to their story" : "Replied to your story") : "Shared a story";
  return <div className="mb-1">
    <p className="mb-1 text-[11px] opacity-80">{label}</p>
    {q.isPending ? <div className="h-14 w-48 animate-pulse rounded-xl bg-background/30" />
      : !q.data ? <div className="w-48 rounded-xl bg-background/30 p-3 text-xs font-semibold opacity-80">Story unavailable</div>
      : <button onClick={() => { if (prepareOpen(s)) { audioContext.current = unlockStorySound(); setOpen(true); } }} className="press flex w-48 items-center gap-2.5 rounded-xl bg-background/30 p-2 text-left">
          <span className="story-ring shrink-0 rounded-full p-[2px]"><Avatar name={q.data.profile.display_name} photo={q.data.profile.avatar_url} size={36} className="ring-0" /></span>
          <span className="min-w-0"><span className="block truncate text-sm font-semibold">@{q.data.profile.username}</span><span className="block text-[11px] font-semibold underline">View story</span></span>
        </button>}
    {open && q.data && <StoryViewer audioContext={audioContext.current} owners={[{ owner: q.data.owner_id, username: q.data.profile.username, name: q.data.profile.display_name, photo: q.data.profile.avatar_url }]} storyId={storyId} onClose={() => { setOpen(false); void q.refetch(); }} />}
  </div>;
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

function StoryMedia({ story, composition, onBeat, paused, covered, bar, onPaused, onNext, onUnavailable, onSeen, audioContext, muted, onMuted }: { story: Story; composition: StoryComposition; onBeat: () => void; paused: boolean; covered: boolean; bar: RefObject<HTMLDivElement | null>; onPaused: (p: boolean) => void; onNext: () => void; onUnavailable: () => void; onSeen: () => void; audioContext: AudioContext | null | undefined; muted: boolean; onMuted: (m: boolean) => void }) {
  const s = useStore();
  const [src,setSrc] = useState<string | null>(null), [error,setError] = useState<string | null>(null), [viewError,setViewError] = useState(false), [loaded,setLoaded] = useState(false), [foreground,setForeground] = useState(() => document.visibilityState === "visible"), [playing,setPlaying] = useState(false), [progress,setProgress] = useState(0), [attempt,setAttempt] = useState(0);
  const video = useRef<HTMLVideoElement>(null), mounted = useRef(false), viewLock = useRef(false), confirmed = useRef(story.seen), presented = useRef(false), elapsed = useRef(0), progressRef = bar;
  const callbacks = useRef({onNext,onUnavailable,onSeen}); callbacks.current = {onNext,onUnavailable,onSeen};
  const viewing = foreground && !error && !covered;
  const mediaTime = useRef(0);
  const sound = useStorySound(composition.beat, viewing && !paused && (story.kind === "photo" ? loaded : playing), muted, mediaTime, audioContext);
  const soundLoading = !!composition.beat && !sound.ready && !sound.error;
  useEffect(() => { if (video.current) video.current.volume = composition.beat?.originalVolume ?? 1; }, [composition.beat?.originalVolume, src]);
  useEffect(() => { if (!playing || !video.current) return; let frame = 0; const tick = () => { mediaTime.current = video.current?.currentTime ?? 0; frame = requestAnimationFrame(tick); }; frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame); }, [playing]);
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
    if (!a || !src || !viewing || paused || soundLoading) { a?.pause(); return; }
    void a.play().catch(() => { if (mounted.current) { onPaused(true); setPlaying(false); } });
  }, [src,paused,viewing,soundLoading]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (story.kind !== "photo" || !loaded || !viewing || soundLoading) return;
    let frame=0, last=performance.now(), presentationFrames=0, ended=false;
    const tick = (now: number) => {
      if (document.visibilityState !== "visible") return;
      if (++presentationFrames===2) { presented.current=true; void mark(); }
      if (!paused) elapsed.current+=Math.min(250,now-last);
      mediaTime.current = elapsed.current / 1000;
      last=now;
      if (progressRef.current) progressRef.current.style.width=`${Math.min(100,elapsed.current/(STORY_PHOTO_SECONDS*10))}%`;
      if (elapsed.current>=STORY_PHOTO_SECONDS*1000 && !ended) { ended=true; callbacks.current.onNext(); return; }
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [story.kind,loaded,viewing,paused,soundLoading]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const a=video.current;
    if (!a || !playing || !viewing || paused || typeof a.requestVideoFrameCallback !== "function") return;
    const frame=a.requestVideoFrameCallback(() => { if (mounted.current && document.visibilityState === "visible") { presented.current=true; void mark(); } });
    return () => a.cancelVideoFrameCallback(frame);
  }, [playing,viewing,paused]); // eslint-disable-line react-hooks/exhaustive-deps
  const mediaError = () => { video.current?.pause(); setPlaying(false); setSrc(null); setError("This media couldn't be played. Retry."); };
  void progress;
  return <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
    <div className="story-canvas story-canvas-frame relative mx-auto overflow-hidden">
    {!foreground ? <p role="status">Playback paused</p> : error ? <div role="alert" data-nogesture className="relative space-y-4 p-6 text-center"><p>{error}</p>{error !== "Story unavailable" && <Button onClick={() => setAttempt(n=>n+1)}>Retry</Button>}</div>
      : !src ? <Loader2 aria-label="Loading story" className="relative h-7 w-7 animate-spin text-muted-foreground" />
      : story.kind === "photo" ? <img src={src} draggable={false} alt={`Story by @${s.profiles.find(p=>p.id===story.owner_id)?.username ?? s.me.username}`} onLoad={() => setLoaded(true)} onError={mediaError} className="relative h-full w-full select-none object-contain" />
      : <video ref={video} src={src} playsInline muted={muted} preload="auto" className="relative h-full w-full object-contain" onPlaying={() => { document.querySelectorAll("audio,video").forEach(el=> {if(el instanceof HTMLMediaElement && el!==video.current) el.pause();}); setPlaying(true);setLoaded(true); }} onPause={() => setPlaying(false)} onWaiting={() => setPlaying(false)} onEnded={() => {if (viewing && !paused) callbacks.current.onNext();}} onError={mediaError} onTimeUpdate={e=> { const a=e.currentTarget; if (Number.isFinite(a.duration)&&a.duration>0) { setProgress(a.currentTime/a.duration); if (progressRef.current) progressRef.current.style.width=`${Math.min(100,a.currentTime/a.duration*100)}%`; } if (!a.paused && a.currentTime>0 && a.readyState>=2 && viewing && document.visibilityState==="visible" && typeof a.requestVideoFrameCallback!=="function") {presented.current=true;void mark();} }} />}
    {src && !error && <StoryLayers composition={composition} onBeat={onBeat} />}
    </div>
    {src && !error && (story.kind==="video" || composition.beat) && <Button data-nogesture variant="ghost" size="icon" aria-label={muted?"Unmute story":"Mute story"} aria-pressed={muted} onClick={()=>{ void sound.resume(); onMuted(!muted); }} className="absolute right-3 top-[calc(max(12px,env(safe-area-inset-top))+64px)] rounded-full bg-background/40 backdrop-blur">{muted?<VolumeX />:<Volume2 />}</Button>}
    {src && !error && paused && !covered && <Button data-nogesture variant="secondary" size="icon" aria-label="Play story" className="absolute bottom-24 right-3 rounded-full" onClick={() => { void sound.resume(); onPaused(false); if (video.current) void video.current.play().catch(() => onPaused(true)); }}><Play /></Button>}
    {sound.error && <p data-nogesture role="alert" className="absolute bottom-24 rounded bg-background/90 px-3 py-1 text-xs">{sound.error}</p>}
    {viewError && <div role="alert" data-nogesture className="absolute bottom-24 flex items-center gap-2 text-xs text-muted-foreground"><span>Viewed state not saved.</span><Button size="sm" variant="secondary" onClick={()=>void mark()}>Retry</Button></div>}
    {void playing}
  </div>;
}
