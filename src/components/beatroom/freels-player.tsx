import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent as RPointerEvent, type WheelEvent as RWheelEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BarChart3, Heart, Home, MessageCircle, Play, Send, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BEATS, type Session } from "./data";
import { SharePostSheet } from "./dm-post-share";
import { useFreel, useFreels } from "./freels-data";
import { captionParts, freelFrames, orderFreels, settlePage, tapZone, videoBox, wordLine } from "./freels";
import { recordFreelEvent, useFreelAuthorStats } from "./freel-events";
import { CommentsBody, primePostStats, useLikeToggle } from "./post-interactions";
import { useSessionMedia } from "./post-grid";
import { frameFit } from "./solo-video";
import { useStore } from "./store";
import { Cover, Sheet, beatIdx } from "./ui";
import { wordAt } from "./word-prompt";
import { WordPrompt } from "./word-prompt-view";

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

/** Heart, comments, send: icons only, 48px targets. The author also gets the statistics of their own Freel. */
function FreelActions({ id, mine, onComments, onShare, onStats }: { id: string; mine: boolean; onComments: () => void; onShare: () => void; onStats: () => void }) {
  // The heart is counted for the author once the server has really stored it.
  const { st, tap } = useLikeToggle(id, (liked) => { if (liked) recordFreelEvent(id, "like"); });
  const heart = useRef<SVGSVGElement>(null);
  const like = () => {
    const want = tap();
    if (want) window.__lovableEvents?.track?.("project.freel_liked");
    if (want && !reducedMotion()) heart.current?.animate([{ transform: "scale(1)" }, { transform: "scale(1.28)" }, { transform: "scale(1)" }], { duration: 240, easing: "ease-out" });
  };
  const gone = st === null;
  const likeTap = useTap(like), commentsTap = useTap(onComments), shareTap = useTap(onShare), statsTap = useTap(onStats);
  const btn = "press grid h-12 w-12 place-items-center rounded-full disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-ring";
  const icon = "h-8 w-8 drop-shadow-[0_1px_3px_rgb(0_0_0/0.6)]";
  return (
    <div className="flex flex-col items-center gap-2">
      <button {...likeTap} disabled={!st} aria-label={st?.liked ? "Unlike" : "Like"} aria-pressed={!!st?.liked} className={btn}><Heart ref={heart} className={`${icon} ${st?.liked ? "text-primary" : "text-foreground"}`} fill={st?.liked ? "currentColor" : "none"} /></button>
      <button {...commentsTap} disabled={gone} aria-label="Comments" className={btn}><MessageCircle className={`${icon} -scale-x-100 text-foreground`} /></button>
      <button {...shareTap} disabled={gone} aria-label="Send in Beatroom Messages" className={btn}><Send className={`${icon} text-foreground`} /></button>
      {mine && <button {...statsTap} aria-label="Statistics" className={btn}><BarChart3 className={`${icon} text-foreground`} /></button>}
    </div>
  );
}

/** Totals of the author's own Freel. The server refuses anyone else, so the button is only an entry point. */
function FreelStatsSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useFreelAuthorStats(id, true);
  const rows: [string, number | undefined][] = [["Views", q.data?.views], ["People who watched", q.data?.viewers], ["Swipes to another Freel", q.data?.swipes], ["Hearts", q.data?.likes], ["Comments opened", q.data?.commentOpens], ["Sent to Buddies", q.data?.buddySends]];
  return (
    <Sheet onClose={onClose} title="Statistics">
      <p className="mb-3 text-xs text-muted-foreground">Only you can see these numbers. They count what other people do on this Freel.</p>
      {q.isError ? <div role="alert"><p className="text-sm text-muted-foreground">Couldn't load the statistics.</p><Button variant="ghost" onClick={() => void q.refetch()}>Try again</Button></div>
        : <dl data-freel-stats className="divide-y divide-border">{rows.map(([label, value]) => <div key={label} className="flex items-center justify-between gap-4 py-3"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="font-display text-lg font-bold tabular-nums">{value ?? "…"}</dd></div>)}</dl>}
    </Sheet>
  );
}

/** Beat name next to its fixed cover: still when it fits; otherwise only the text scrolls — start, short wait, to the last word, short pause, again. */
function BeatName({ title }: { title: string }) {
  const area = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const container = area.current, label = text.current;
    if (!container || !label) return;
    let animation: Animation | undefined;
    const measure = () => {
      animation?.cancel(); animation = undefined;
      const distance = label.scrollWidth - container.clientWidth;
      if (reducedMotion() || container.clientWidth === 0 || distance <= 1) return;
      const travel = Math.max(2500, distance / 28 * 1000), wait = 1200, pause = 900, duration = wait + travel + pause;
      animation = label.animate([
        { transform: "translateX(0)", offset: 0 },
        { transform: "translateX(0)", offset: wait / duration },
        { transform: `translateX(-${distance}px)`, offset: (wait + travel) / duration },
        { transform: `translateX(-${distance}px)`, offset: 1 },
      ], { duration, iterations: Infinity, easing: "linear" });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(container); observer.observe(label);
    measure();
    return () => { observer.disconnect(); animation?.cancel(); };
  }, [title]);
  return <span ref={area} data-freel-beat-name className="block min-w-0 overflow-hidden text-[13px] font-semibold drop-shadow-[0_1px_2px_rgb(0_0_0/0.7)]"><span ref={text} className="block w-max whitespace-nowrap">{title}</span></span>;
}

type Tap = MutableRefObject<((at: { x: number; y: number }) => void) | null>;

/**
 * One Freel. Neighbours stay mounted (and preloaded) but only the current one of the visible screen ever plays.
 * `current` = this is the Freel on screen; `screenOn` = the player is the top screen. A covered player (a profile
 * opened from a tag) only pauses: frame, pause state and position are kept for the way back.
 */
function FreelSlide({ post, current, screenOn, tap, onComments, onShare, onStats }: { post: Session; current: boolean; screenOn: boolean; tap: Tap; onComments: () => void; onShare: () => void; onStats: () => void }) {
  const s = useStore();
  const m = useSessionMedia(post);
  const x = m.x;
  const active = current && screenOn;
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<"cover" | "contain">("cover");
  const [picture, setPicture] = useState({ w: 0, h: 0 });
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [silent, setSilent] = useState(false);
  const [paused, setPausedState] = useState(false);
  const pausedRef = useRef(false);
  const setPaused = (v: boolean) => { pausedRef.current = v; setPausedState(v); };
  /** Index of the frame whose @username tag is shown; only while paused. */
  const [tag, setTag] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const viewed = useRef(false);
  const ready = m.st === "ready";
  useEffect(() => {
    const el = box.current; if (!el) return;
    const read = () => setArea((a) => a.w === el.clientWidth && a.h === el.clientHeight ? a : { w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(read); ro.observe(el); read();
    return () => ro.disconnect();
  }, []);
  const view = () => {
    if (viewed.current) return; viewed.current = true;
    recordFreelEvent(post.id, "view");
    window.__lovableEvents?.track?.("project.freel_viewed");
  };
  useEffect(() => {
    const v = m.ref.current; if (!v) return;
    if (!current) { v.pause(); if (ready) { try { v.currentTime = 0; } catch { /* not seekable */ } } setPaused(false); setTag(null); setMore(false); viewed.current = false; return; }
    if (!screenOn) { v.pause(); return; }
    // Back from a profile opened on a paused Freel: same frame, still paused.
    if (!ready || pausedRef.current) return;
    v.muted = false; setSilent(false);
    // Browsers that refuse sound without a fresh tap still show the video; one tap turns the sound on.
    void v.play().then(view).catch(() => { v.muted = true; setSilent(true); void v.play().then(view).catch(() => setPaused(true)); });
  }, [current, screenOn, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const author = x.ownerId === s.uid ? s.me.username : s.profiles.find((p) => p.id === x.ownerId)?.username;
  // The recorder stacks the participants top to bottom in this order; a solo take is one frame of its author.
  const frames = freelFrames(x.participants.length);
  const names = frames === 1 ? [author] : x.participants.slice(0, frames).map((n) => n.replace(/^@/, ""));
  const vb = videoBox(area, picture, fit);
  useEffect(() => {
    if (!active) return;
    tap.current = (at) => {
      const v = m.ref.current, el = box.current; if (!v || !ready || !el) return;
      if (v.muted) { v.muted = false; setSilent(false); if (v.paused) { void v.play().catch(() => {}); setPaused(false); setTag(null); } return; }
      const r = el.getBoundingClientRect();
      const zone = vb.h > 0 ? tapZone((at.y - r.top - vb.y) / vb.h, frames) : { kind: "toggle" as const };
      if (zone.kind === "frame") { v.pause(); setPaused(true); setTag(zone.index); return; }
      if (v.paused) { void v.play().catch(() => {}); setPaused(false); setTag(null); }
      else { v.pause(); setPaused(true); setTag(frames === 1 ? 0 : null); }
    };
    return () => { tap.current = null; };
  }, [active, ready, tap, frames, vb.y, vb.h]); // eslint-disable-line react-hooks/exhaustive-deps
  const beat = BEATS.find((b) => b.id === x.beat);
  const tagName = tag !== null && paused ? names[tag] : undefined;
  const openTagged = () => { if (!tagName) return; s.push(tagName !== s.me.username && s.real(tagName)?.profile.role === "producer" ? { k: "producer", name: tagName } : { k: "user", name: tagName }); };
  const failed = m.st === "error" || m.st === "none";
  const tagTap = useTap(openTagged), moreTap = useTap(() => setMore((v) => !v));
  const caption = (x.caption ?? "").trim();
  const word = current ? wordAt(x.words, m.shown) : null;
  return (
    <div ref={box} data-freel={post.id} data-active={active} data-paused={paused} className="absolute inset-0 overflow-hidden bg-background">
      <video {...m.media} loop {...(x.thumb ?? x.cover ? { poster: (x.thumb ?? x.cover) as string } : {})} aria-label={`Freel ${x.title}`}
        onLoadedMetadata={(e) => { m.media.onLoadedMetadata(e); const v = e.currentTarget; setPicture({ w: v.videoWidth, h: v.videoHeight }); setFit(frameFit(v.videoWidth, v.videoHeight)); }}
        className={`pointer-events-none absolute inset-0 h-full w-full ${fit === "contain" ? "object-contain" : "object-cover"}`} />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-b from-background/55 to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[26%] bg-linear-to-t from-background/80 via-background/30 to-transparent" />
      {/* Words shown while recording, at the same video times; one fixed place for every viewer, never draggable. */}
      {word && !failed && <div className="pointer-events-none absolute" style={{ left: vb.x, top: vb.y, width: vb.w, height: vb.h }}><WordPrompt word={word} anchor="video" lockedAt={wordLine(frames)} /></div>}
      {active && paused && !failed && <div aria-hidden className={`pointer-events-none absolute inset-0 grid place-items-center ${word ? "translate-y-24" : ""}`}><span className="grid h-20 w-20 place-items-center rounded-full bg-background/45 backdrop-blur-sm"><Play className="h-9 w-9 translate-x-0.5 text-foreground" fill="currentColor" /></span></div>}
      {active && silent && !paused && <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top,0px)+64px)] flex justify-center"><span className="flex items-center gap-1.5 rounded-full bg-background/60 px-3 py-1.5 text-xs font-semibold backdrop-blur-sm"><VolumeX className="h-4 w-4" />Tap for sound</span></div>}
      {tagName && !failed && <button {...tagTap} data-freel-tag={tag} aria-label={`Open profile of @${tagName}`}
        style={{ left: vb.x + 14, top: tag === 0 ? `max(calc(env(safe-area-inset-top, 0px) + 60px), ${vb.y + 12}px)` : vb.y + (vb.h * (tag ?? 0)) / frames + 14 }}
        className="press absolute z-[2] max-w-[70%] truncate rounded-full bg-background/70 px-3.5 py-2 text-sm font-bold backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-ring">@{tagName}</button>}
      {failed && <div role="alert" className="absolute inset-0 grid place-items-center px-8 text-center"><div><p className="text-sm text-muted-foreground">This Freel is unavailable or couldn't be loaded.</p><Button variant="outline" className="mt-3" onClick={m.retry}>Try again</Button></div></div>}
      <div className="absolute inset-x-0 bottom-0 px-4 pb-[calc(env(safe-area-inset-bottom,0px)+6px)]">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
          <div className="min-w-0">
            {caption && <button {...moreTap} data-freel-caption aria-expanded={more} aria-label={more ? "Show less of the caption" : "Show the whole caption"}
              className={`w-full text-left text-sm leading-snug text-foreground/95 drop-shadow-[0_1px_2px_rgb(0_0_0/0.7)] [overflow-wrap:anywhere] whitespace-pre-line ${more ? "no-scrollbar block max-h-[38dvh] overflow-y-auto" : "line-clamp-2"}`}>
              {captionParts(caption).map((part, i) => part.tag ? <span key={i} className="font-bold">{part.text}</span> : part.text)}
            </button>}
          </div>
          <FreelActions id={post.id} mine={!!s.uid && x.ownerId === s.uid} onComments={onComments} onShare={onShare} onStats={onStats} />
        </div>
        {beat && <div className="mt-2 flex justify-center"><div data-freel-beat className="flex min-w-0 max-w-full items-center gap-2">
          <span className="shrink-0"><Cover index={beatIdx(beat)} title={beat.title} size={22} rounded="rounded-[5px]" src={beat.cover ?? null} /></span>
          <BeatName key={`${post.id}:${current}`} title={beat.title} />
        </div></div>}
        <div role="progressbar" aria-label="Video progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(current ? m.pct : 0)} className="mt-2 h-0.5 w-full overflow-hidden rounded-full bg-foreground/25">
          <div data-freel-progress className="h-full rounded-full bg-foreground" style={{ width: `${current ? m.pct : 0}%` }} />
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
  const tap: Tap = useRef(null);
  const [offset, setOffset] = useState(0);
  const [moving, setMoving] = useState(false);
  const settle = useRef<{ dir: -1 | 0 | 1; timer: ReturnType<typeof setTimeout> } | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; lastY: number; lastT: number; v: number; axis: "x" | "y" | null } | null>(null);
  const [comments, setComments] = useState(false);
  const [panelShown, setPanelShown] = useState(false);
  const [panelDrag, setPanelDrag] = useState<number | null>(null);
  const [share, setShare] = useState(false);
  const [stats, setStats] = useState(false);
  // Sheets open on pointer-up; the click the browser sends right after would land on the sheet's backdrop and close it.
  const sheetAt = useRef(0);
  const openSheet = (set: (v: boolean) => void) => { sheetAt.current = performance.now(); set(true); };
  const closeSheet = (set: (v: boolean) => void) => { if (performance.now() - sheetAt.current > 450) set(false); };
  const panel = useRef<HTMLDivElement>(null);
  const height = () => root.current?.clientHeight || 1;

  const finish = useCallback(() => {
    const st = settle.current; if (!st) return;
    clearTimeout(st.timer); settle.current = null;
    if (st.dir !== 0) {
      const next = list[index + st.dir], left = list[index];
      if (next) {
        // Leaving a Freel for the next or previous one is a swipe on the Freel that was left.
        if (left) recordFreelEvent(left.id, "swipe");
        window.__lovableEvents?.track?.("project.freel_swiped", { direction: st.dir === 1 ? "next" : "previous" });
        setCurId(next.id);
      }
    }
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

  const openComments = () => {
    setPanelShown(true); setComments(true);
    const on = list[index]; if (on) recordFreelEvent(on.id, "comments_open");
    window.__lovableEvents?.track?.("project.freel_comments_opened");
  };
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
    if (!g.axis) { if (e.type === "pointerup") { if (comments) closeComments(); else tap.current?.({ x: e.clientX, y: e.clientY }); } return; }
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
                <FreelSlide post={x} current={rel === 0} screenOn={active} tap={tap} onComments={openComments} onShare={() => openSheet(setShare)} onStats={() => openSheet(setStats)} />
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
      {share && cur && <SharePostSheet postId={cur.id} onClose={() => closeSheet(setShare)} onSent={() => {
        // Counted for the author only after the server confirmed the message to the Buddy.
        recordFreelEvent(cur.id, "buddy_send");
        window.__lovableEvents?.track?.("project.freel_sent_to_buddy");
      }} />}
      {stats && cur && <FreelStatsSheet id={cur.id} onClose={() => closeSheet(setStats)} />}
    </div>
  );
}
