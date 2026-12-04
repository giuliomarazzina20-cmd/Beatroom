import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent as RPointerEvent, type WheelEvent as RWheelEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Heart, Home, MessageCircle, Play, Send, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BEATS, type Session } from "./data";
import { SharePostSheet } from "./dm-post-share";
import { useFreel, useFreels } from "./freels-data";
import { orderFreels, settlePage } from "./freels";
import { CommentsBody, primePostStats, useLikeToggle } from "./post-interactions";
import { useSessionMedia } from "./post-grid";
import { frameFit } from "./solo-video";
import { useStore } from "./store";
import { Avatar, Cover, beatIdx } from "./ui";

const EASE = "cubic-bezier(.22,.8,.3,1)";
const PAGE_MS = 260;
const PANEL_MS = 300;
/** How far the video rises while comments are open, as a share of the screen height. */
const COMMENTS_SHIFT = 0.2;

function reducedMotion() { return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches; }

/**
 * Button activation that does not depend on the browser's synthesized click: right after a fast swipe some
 * browsers swallow the next tap's click, while pointer events still arrive. Keyboard and mouse clicks still work.
 */
function useTap(fn: () => void) {
  const down = useRef<{ id: number; x: number; y: number } | null>(null);
  const handled = useRef(-1e9);
  return {
    onPointerDown: (e: RPointerEvent) => { down.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; },
    onPointerCancel: () => { down.current = null; },
    onPointerUp: (e: RPointerEvent) => {
      const d = down.current; down.current = null;
      if (!d || d.id !== e.pointerId || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12 || (e.currentTarget as HTMLButtonElement).disabled) return;
      handled.current = e.timeStamp; fn();
    },
    onClick: (e: { timeStamp: number }) => { if (e.timeStamp - handled.current < 700) return; fn(); },
  };
}

/** Heart, comments, send: icons only, 48px targets. */
function FreelActions({ id, onComments, onShare }: { id: string; onComments: () => void; onShare: () => void }) {
  const { st, tap } = useLikeToggle(id);
  const heart = useRef<SVGSVGElement>(null);
  const like = () => {
    const want = tap();
    if (want && !reducedMotion()) heart.current?.animate([{ transform: "scale(1)" }, { transform: "scale(1.28)" }, { transform: "scale(1)" }], { duration: 240, easing: "ease-out" });
  };
  const gone = st === null;
  const likeTap = useTap(like), commentsTap = useTap(onComments), shareTap = useTap(onShare);
  const btn = "press grid h-12 w-12 place-items-center rounded-full disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-ring";
  const icon = "h-8 w-8 drop-shadow-[0_1px_3px_rgb(0_0_0/0.6)]";
  return (
    <div className="flex flex-col items-center gap-2">
      <button {...likeTap} disabled={!st} aria-label={st?.liked ? "Unlike" : "Like"} aria-pressed={!!st?.liked} className={btn}><Heart ref={heart} className={`${icon} ${st?.liked ? "text-primary" : "text-foreground"}`} fill={st?.liked ? "currentColor" : "none"} /></button>
      <button {...commentsTap} disabled={gone} aria-label="Comments" className={btn}><MessageCircle className={`${icon} -scale-x-100 text-foreground`} /></button>
      <button {...shareTap} disabled={gone} aria-label="Send in Beatroom Messages" className={btn}><Send className={`${icon} text-foreground`} /></button>
    </div>
  );
}

type Tap = MutableRefObject<(() => void) | null>;

/** One Freel. Neighbours stay mounted (and preloaded) but only the active one ever plays. */
function FreelSlide({ post, active, tap, onComments, onShare }: { post: Session; active: boolean; tap: Tap; onComments: () => void; onShare: () => void }) {
  const s = useStore();
  const m = useSessionMedia(post);
  const x = m.x;
  const [fit, setFit] = useState<"cover" | "contain">("cover");
  const [silent, setSilent] = useState(false);
  const [paused, setPaused] = useState(false);
  const ready = m.st === "ready";
  useEffect(() => {
    const v = m.ref.current; if (!v) return;
    if (!active) { v.pause(); if (ready) { try { v.currentTime = 0; } catch { /* not seekable */ } } setPaused(false); return; }
    if (!ready) return;
    v.muted = false; setSilent(false);
    // Browsers that refuse sound without a fresh tap still show the video; one tap turns the sound on.
    void v.play().catch(() => { v.muted = true; setSilent(true); void v.play().catch(() => setPaused(true)); });
  }, [active, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!active) return;
    tap.current = () => {
      const v = m.ref.current; if (!v || !ready) return;
      if (v.muted) { v.muted = false; setSilent(false); if (v.paused) { void v.play().catch(() => {}); setPaused(false); } return; }
      if (v.paused) { void v.play().catch(() => {}); setPaused(false); } else { v.pause(); setPaused(true); }
    };
    return () => { tap.current = null; };
  }, [active, ready, tap]); // eslint-disable-line react-hooks/exhaustive-deps
  const author = x.ownerId === s.uid ? { username: s.me.username, display_name: s.me.name, avatar_url: s.me.photo } : s.profiles.find((p) => p.id === x.ownerId);
  const beat = BEATS.find((b) => b.id === x.beat);
  const openAuthor = () => { if (!author) return; s.push(author.username !== s.me.username && s.real(author.username)?.profile.role === "producer" ? { k: "producer", name: author.username } : { k: "user", name: author.username }); };
  const failed = m.st === "error" || m.st === "none";
  const authorTap = useTap(openAuthor);
  return (
    <div data-freel={post.id} data-active={active} className="absolute inset-0 overflow-hidden bg-background">
      <video {...m.media} loop {...(x.cover ? { poster: x.cover } : {})} aria-label={`Freel ${x.title}`}
        onLoadedMetadata={(e) => { m.media.onLoadedMetadata(e); setFit(frameFit(e.currentTarget.videoWidth, e.currentTarget.videoHeight)); }}
        className={`pointer-events-none absolute inset-0 h-full w-full ${fit === "contain" ? "object-contain" : "object-cover"}`} />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-b from-background/55 to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%] bg-linear-to-t from-background/85 via-background/35 to-transparent" />
      {active && paused && !failed && <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center"><span className="grid h-20 w-20 place-items-center rounded-full bg-background/45 backdrop-blur-sm"><Play className="h-9 w-9 translate-x-0.5 text-foreground" fill="currentColor" /></span></div>}
      {active && silent && !paused && <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top,0px)+64px)] flex justify-center"><span className="flex items-center gap-1.5 rounded-full bg-background/60 px-3 py-1.5 text-xs font-semibold backdrop-blur-sm"><VolumeX className="h-4 w-4" />Tap for sound</span></div>}
      {failed && <div role="alert" className="absolute inset-0 grid place-items-center px-8 text-center"><div><p className="text-sm text-muted-foreground">This Freel is unavailable or couldn't be loaded.</p><Button variant="outline" className="mt-3" onClick={m.retry}>Try again</Button></div></div>}
      <div className="absolute inset-x-0 bottom-0 px-4 pb-[calc(env(safe-area-inset-bottom,0px)+14px)]">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
          <div className="min-w-0 pb-1">
            <button {...authorTap} disabled={!author} className="press flex max-w-full min-w-0 items-center gap-2.5 text-left">
              <Avatar name={author?.display_name ?? "?"} photo={author?.avatar_url ?? null} size={36} />
              <span className="min-w-0 truncate text-[15px] font-bold drop-shadow-[0_1px_2px_rgb(0_0_0/0.7)]">@{author?.username ?? "user"}</span>
            </button>
            {x.title.trim() && <p className="mt-1.5 line-clamp-2 break-words pl-[46px] text-sm text-foreground/90 drop-shadow-[0_1px_2px_rgb(0_0_0/0.7)] [overflow-wrap:anywhere]">{x.title}</p>}
            {beat && <div className="mt-3 flex min-w-0 items-center gap-2.5">
              <span className="grid w-9 shrink-0 place-items-center"><Cover index={beatIdx(beat)} title={beat.title} size={30} rounded="rounded-md" src={beat.cover ?? null} /></span>
              <span className="min-w-0 truncate text-sm font-bold drop-shadow-[0_1px_2px_rgb(0_0_0/0.7)]">{beat.title}</span>
            </div>}
          </div>
          <FreelActions id={post.id} onComments={onComments} onShare={onShare} />
        </div>
        <div role="progressbar" aria-label="Video progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(active ? m.pct : 0)} className="mt-3 h-0.5 w-full overflow-hidden rounded-full bg-foreground/25">
          <div data-freel-progress className="h-full rounded-full bg-foreground" style={{ width: `${active ? m.pct : 0}%` }} />
        </div>
      </div>
    </div>
  );
}

/** Full-screen Freels: one video per screen, vertical one-by-one paging, comments panel that lifts the video. */
export function FreelsScreen({ startId, active }: { startId: string; active: boolean }) {
  const s = useStore(); const qc = useQueryClient();
  const q = useFreels(s.uid);
  const feed = useMemo(() => orderFreels(q.data?.pages.flat() ?? [], null), [q.data]);
  // A Freel opened from a message may sit outside the loaded recommendations: decide once, then keep the order stable.
  const [pinFirst, setPinFirst] = useState<boolean | null>(null);
  useEffect(() => { if (pinFirst === null && !q.isPending) setPinFirst(!feed.some((x) => x.id === startId)); }, [pinFirst, q.isPending, feed, startId]);
  const pin = useFreel(s.uid, startId, pinFirst === true);
  const list = useMemo(() => orderFreels(feed, pinFirst ? pin.data ?? null : null), [feed, pinFirst, pin.data]);
  const [curId, setCurId] = useState(startId);
  const found = list.findIndex((x) => x.id === curId);
  const lastIndex = useRef(0);
  if (found >= 0) lastIndex.current = found;
  const index = found >= 0 ? found : Math.max(0, Math.min(lastIndex.current, list.length - 1));
  const loading = q.isPending || pinFirst === null || (pinFirst && pin.isPending);
  const missing = !loading && pinFirst === true && !pin.data && curId === startId;
  const hasPrev = index > 0, hasNext = index < list.length - 1;
  const around = [list[index - 1], list[index], list[index + 1]].filter((x): x is Session => !!x);
  const aroundKey = around.map((x) => x.id).join(",");
  useEffect(() => { if (aroundKey) void primePostStats(qc, aroundKey.split(",")); }, [aroundKey, qc]);
  useEffect(() => { if (list.length && index >= list.length - 3 && q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage(); }, [index, list.length, q.hasNextPage, q.isFetchingNextPage, q.fetchNextPage]);

  const root = useRef<HTMLDivElement>(null);
  const tap = useRef<(() => void) | null>(null);
  const [offset, setOffset] = useState(0);
  const [moving, setMoving] = useState(false);
  const settle = useRef<{ dir: -1 | 0 | 1; timer: ReturnType<typeof setTimeout> } | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; lastY: number; lastT: number; v: number; axis: "x" | "y" | null } | null>(null);
  const [comments, setComments] = useState(false);
  const [panelShown, setPanelShown] = useState(false);
  const [panelDrag, setPanelDrag] = useState<number | null>(null);
  const [share, setShare] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const height = () => root.current?.clientHeight || 1;

  const finish = useCallback(() => {
    const st = settle.current; if (!st) return;
    clearTimeout(st.timer); settle.current = null;
    if (st.dir !== 0) { const next = list[index + st.dir]; if (next) setCurId(next.id); }
    setMoving(false); setOffset(0);
  }, [list, index]);
  const finishRef = useRef(finish); finishRef.current = finish;
  const go = (dir: -1 | 0 | 1) => {
    if (settle.current) return;
    if (dir === 0 && offset === 0) return;
    setMoving(true); setOffset(-dir * height());
    settle.current = { dir, timer: setTimeout(() => finishRef.current(), reducedMotion() ? 0 : PAGE_MS + 60) };
  };
  useEffect(() => () => { if (settle.current) clearTimeout(settle.current.timer); }, []);

  const openComments = () => { setPanelShown(true); setComments(true); };
  const closeComments = () => { setComments(false); setPanelDrag(null); };
  useEffect(() => { if (comments || !panelShown) return; const t = setTimeout(() => setPanelShown(false), PANEL_MS); return () => clearTimeout(t); }, [comments, panelShown]);

  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (settle.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    if ((e.target as Element).closest("button,a,input,textarea")) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, lastY: e.clientY, lastT: e.timeStamp, v: 0, axis: null };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    const g = drag.current; if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.axis && Math.hypot(dx, dy) >= 8) g.axis = Math.abs(dy) >= Math.abs(dx) ? "y" : "x";
    if (g.axis !== "y" || comments) return;
    const dt = e.timeStamp - g.lastT;
    if (dt > 0) { g.v = 0.6 * g.v + 0.4 * ((e.clientY - g.lastY) / dt); g.lastY = e.clientY; g.lastT = e.timeStamp; }
    // Rubber band at the first and last Freel.
    setOffset((dy > 0 && !hasPrev) || (dy < 0 && !hasNext) ? dy * 0.25 : dy);
  };
  const onUp = (e: RPointerEvent<HTMLDivElement>) => {
    const g = drag.current; if (!g || g.id !== e.pointerId) return;
    drag.current = null;
    // With comments open a tap on the video closes them; no gesture on the video changes Freel.
    if (!g.axis) { if (e.type === "pointerup") { if (comments) closeComments(); else tap.current?.(); } return; }
    if (g.axis !== "y" || comments) return;
    go(e.type === "pointerup" ? settlePage(e.clientY - g.y, g.v, height(), hasPrev, hasNext) : 0);
  };
  // Desktop: arrow keys and one page per wheel gesture.
  const wheelLock = useRef(0);
  useEffect(() => {
    if (!active) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element | null)?.closest?.("input,textarea")) return;
      if (e.key === "Escape") { if (comments) closeComments(); return; }
      if (comments || share) return;
      if (e.key === "ArrowDown" && hasNext) { e.preventDefault(); go(1); }
      if (e.key === "ArrowUp" && hasPrev) { e.preventDefault(); go(-1); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const onWheel = (e: RWheelEvent) => {
    if (comments || share || settle.current || Math.abs(e.deltaY) < 30 || e.timeStamp < wheelLock.current) return;
    if (e.deltaY > 0 ? !hasNext : !hasPrev) return;
    wheelLock.current = e.timeStamp + 900;
    go(e.deltaY > 0 ? 1 : -1);
  };

  // Comments panel handle: follows the finger, closes past a short pull; the video comes back in the same motion.
  const pull = useRef<{ id: number; y: number; lastY: number; lastT: number; v: number } | null>(null);
  const handleDown = (e: RPointerEvent<HTMLDivElement>) => { pull.current = { id: e.pointerId, y: e.clientY, lastY: e.clientY, lastT: e.timeStamp, v: 0 }; e.currentTarget.setPointerCapture(e.pointerId); };
  const handleMove = (e: RPointerEvent<HTMLDivElement>) => {
    const g = pull.current; if (!g || g.id !== e.pointerId) return;
    const dt = e.timeStamp - g.lastT; if (dt > 0) { g.v = (e.clientY - g.lastY) / dt; g.lastY = e.clientY; g.lastT = e.timeStamp; }
    setPanelDrag(Math.max(0, e.clientY - g.y));
  };
  const handleUp = (e: RPointerEvent<HTMLDivElement>) => {
    const g = pull.current; if (!g || g.id !== e.pointerId) return; pull.current = null;
    const dy = Math.max(0, e.clientY - g.y);
    if (e.type === "pointerup" && (dy > 90 || (g.v > 0.5 && dy > 20))) closeComments(); else setPanelDrag(null);
  };
  const panelH = panel.current?.offsetHeight || 1;
  const openShare = comments ? Math.max(0, 1 - (panelDrag ?? 0) / panelH) : 0;
  const still = reducedMotion();
  const panelMove = panelDrag !== null || still ? "none" : `transform ${PANEL_MS}ms ${EASE}`;

  const cur = list[index];
  const goHome = () => { s.goTab("home"); requestAnimationFrame(() => document.querySelector("[data-tab-scroll]")?.scrollTo({ top: 0 })); };
  const homeTap = useTap(goHome);
  return (
    <div ref={root} data-freels-player className="absolute inset-0 z-20 overflow-hidden bg-background text-foreground">
      <div className="relative mx-auto h-full w-full max-w-[calc(100dvh*9/16)] overflow-hidden lg:max-w-[calc(100dvh*10/16)]">
        <div data-freels-stage className="absolute inset-0 touch-none select-none" style={{ transform: `translate3d(0, ${-openShare * COMMENTS_SHIFT * 100}%, 0)`, transition: panelMove }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
          <div data-freels-track className="absolute inset-0" style={{ transform: `translate3d(0, ${offset}px, 0)`, transition: moving && !still ? `transform ${PAGE_MS}ms ${EASE}` : "none" }}
            onTransitionEnd={(e) => { if (e.target === e.currentTarget && e.propertyName === "transform") finish(); }}>
            {around.map((x) => {
              const rel = list.indexOf(x) - index;
              return <div key={x.id} className="absolute inset-0" style={{ transform: `translate3d(0, ${rel * 100}%, 0)` }} aria-hidden={rel !== 0} {...(rel !== 0 ? { inert: true } : {})}>
                <FreelSlide post={x} active={active && rel === 0} tap={tap} onComments={openComments} onShare={() => setShare(true)} />
              </div>;
            })}
          </div>
          {loading && <p role="status" className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">Loading Freels…</p>}
          {!loading && !list.length && <div className="absolute inset-0 grid place-items-center px-8 text-center"><p className="text-sm text-muted-foreground">{q.isError ? "Couldn't load Freels." : "No Freels yet."}</p></div>}
        </div>
        <header className="pointer-events-none absolute inset-x-0 top-0 z-10 grid grid-cols-[1fr_auto_1fr] items-center px-3 pt-[calc(env(safe-area-inset-top,0px)+8px)]">
          <span><button data-swipe-back onClick={s.pop} aria-label="Back" className="sr-only">Back</button></span>
          <h1 className="font-display text-lg font-bold tracking-tight drop-shadow-[0_1px_3px_rgb(0_0_0/0.6)]">Freels</h1>
          <span className="flex justify-end"><button {...homeTap} aria-label="Home" className="press pointer-events-auto grid h-12 w-12 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-ring"><Home className="h-7 w-7 drop-shadow-[0_1px_3px_rgb(0_0_0/0.6)]" /></button></span>
        </header>
        {missing && <p role="alert" className="absolute inset-x-4 top-[calc(env(safe-area-inset-top,0px)+64px)] z-10 rounded-2xl border border-primary/40 bg-background/80 p-3 text-center text-sm font-semibold text-primary backdrop-blur-sm">This Freel is no longer available.</p>}
        <div ref={panel} role="region" aria-label="Comments" aria-hidden={!comments} {...(!comments ? { inert: true } : {})} data-freel-comments data-open={comments}
          className="absolute inset-x-0 bottom-0 z-20 flex h-[62%] flex-col rounded-t-3xl border-t border-border bg-surface"
          style={{ transform: comments ? `translate3d(0, ${panelDrag ?? 0}px, 0)` : "translate3d(0, 100%, 0)", transition: panelMove }}>
          <div onPointerDown={handleDown} onPointerMove={handleMove} onPointerUp={handleUp} onPointerCancel={handleUp} aria-label="Drag down to close comments" className="shrink-0 cursor-grab touch-none px-5 pb-2 pt-3">
            <div className="mx-auto h-1 w-10 rounded-full bg-muted-foreground/50" />
            <h2 className="mt-3 text-center font-display text-base font-bold">Comments</h2>
          </div>
          <div className="no-scrollbar min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-5 pb-[calc(env(safe-area-inset-bottom,0px)+12px)]">
            {panelShown && cur && <CommentsBody key={cur.id} id={cur.id} onClose={closeComments} fill />}
          </div>
        </div>
      </div>
      {share && cur && <SharePostSheet postId={cur.id} onClose={() => setShare(false)} />}
    </div>
  );
}
