import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import type { Session } from "./data";
import { useFreels } from "./freels-data";
import { SHOWCASE_MAX, freelAfterShowcase, freelThumb, orderFreels, overscrollOpens, previewWindow } from "./freels";
import { useThumbBackfill } from "./freel-thumb";
import { recordingUrl } from "./recorder";
import { useStore } from "./store";

/**
 * One vertical showcase card. The thumbnail arrives with the card data and is on screen first; a video preview is
 * laid over it only once its first frame is decoded, so the card never flashes black and keeps its size.
 * Video loads only while the card is on screen; the loop is muted and never starts sound.
 */
function FreelCard({ post, live, eager, onOpen }: { post: Session; live: boolean; eager: boolean; onOpen: () => void }) {
  const s = useStore();
  const card = useRef<HTMLButtonElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);
  const [frame, setFrame] = useState(false);
  useEffect(() => {
    const el = card.current;
    if (!el || typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const ob = new IntersectionObserver((es) => setVisible(es.some((e) => e.isIntersecting)), { threshold: 0.35 });
    ob.observe(el);
    return () => ob.disconnect();
  }, []);
  const loop = post.previewStart !== null && post.previewStart !== undefined;
  const thumb = freelThumb(post);
  // Without any still image the card falls back to a frame of the video itself.
  const needsVideo = loop || !thumb;
  const url = useQuery({ queryKey: ["freel-card-url", post.id, post.audioPath], enabled: needsVideo && visible && !!post.audioPath, queryFn: () => recordingUrl(post.audioPath ?? ""), staleTime: 4 * 60_000, retry: 1 });
  const play = loop && live && visible;
  useEffect(() => {
    const v = video.current; if (!v || !loop) return;
    if (play) void v.play().catch(() => {}); else v.pause();
  }, [play, loop, url.data]);
  useEffect(() => { setFrame(false); }, [url.data]);
  const win = (v: HTMLVideoElement) => previewWindow(post.previewStart, Number.isFinite(v.duration) && v.duration > 0 ? v.duration : post.secs);
  // The video replaces the thumbnail only when a decoded frame of the chosen interval is available.
  const check = (v: HTMLVideoElement) => { if (v.readyState >= 2 && (!loop || v.currentTime >= win(v).from - 0.5)) setFrame(true); };
  const author = post.ownerId === s.uid ? s.me.username : s.profiles.find((p) => p.id === post.ownerId)?.username;
  return (
    <button ref={card} onClick={onOpen} data-freel-card={post.id} data-preview={loop ? "video" : thumb ? "image" : "frame"} data-video-shown={frame} aria-label={`Open Freel ${post.title}${author ? ` by @${author}` : ""}`}
      className="press relative aspect-[9/15] w-[calc((100%_+_8px)/1.5)] shrink-0 snap-start overflow-hidden rounded-2xl border border-border bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:w-60">
      {thumb && <img src={thumb} alt="" draggable={false} decoding={eager ? "sync" : "async"} loading={eager ? "eager" : "lazy"} {...(eager ? { fetchPriority: "high" as const } : {})} className="absolute inset-0 h-full w-full object-cover" />}
      {needsVideo && url.data && (
        <video ref={video} muted playsInline disablePictureInPicture tabIndex={-1} aria-hidden preload={loop ? "auto" : "metadata"} src={loop ? url.data : `${url.data}#t=0.1`}
          onLoadedMetadata={(e) => { if (loop) { try { e.currentTarget.currentTime = win(e.currentTarget).from; } catch { /* not seekable yet */ } } }}
          onLoadedData={(e) => check(e.currentTarget)} onSeeked={(e) => check(e.currentTarget)}
          onTimeUpdate={(e) => { const v = e.currentTarget; check(v); if (!loop) return; const w = win(v); if (w.to > 0 && (v.currentTime >= w.to - 0.05 || v.currentTime < w.from - 0.5)) v.currentTime = w.from; }}
          onEnded={(e) => { if (!loop) return; const v = e.currentTarget; v.currentTime = win(v).from; if (play) void v.play().catch(() => {}); }}
          onError={() => { setFrame(false); void url.refetch(); }}
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-150 ${frame ? "opacity-100" : "opacity-0"}`} />
      )}
    </button>
  );
}

/** Home "Freels per te": up to ten recommended Freels; one full card and half of the next on phones. */
export function FreelsShowcase({ active }: { active: boolean }) {
  const s = useStore();
  const q = useFreels(s.uid);
  const all = orderFreels(q.data?.pages.flat() ?? [], null);
  const cards = all.slice(0, SHOWCASE_MAX);
  useThumbBackfill(cards, s.uid);
  const scroller = useRef<HTMLDivElement>(null);
  const lastScroll = useRef(0);
  const touch = useRef<{ x: number; y: number; atEnd: boolean; restedMs: number } | null>(null);
  const open = (id: string) => { s.setPlaying(false); s.push({ k: "freels", startId: id }); };
  return (
    <div data-freels-showcase className="mb-7">
      {q.isPending && <div role="status" aria-label="Loading Freels" className="flex gap-3 overflow-hidden px-5 md:px-8 lg:px-0">{[0, 1].map((i) => <span key={i} className="aspect-[9/15] w-[calc((100%_+_8px)/1.5)] shrink-0 animate-pulse rounded-2xl bg-surface md:w-60" />)}</div>}
      {q.isError && <div role="alert" className="px-5 md:px-8 lg:px-0"><p className="text-sm text-muted-foreground">Couldn't load Freels.</p><Button variant="ghost" onClick={() => void q.refetch()}>Try again</Button></div>}
      {!q.isPending && !q.isError && !cards.length && <p className="px-5 text-sm text-muted-foreground md:px-8 lg:px-0">No Freels yet. Post a video freestyle to see it here.</p>}
      {cards.length > 0 && (
        <div ref={scroller} aria-label="Freels per te" role="list"
          onScroll={() => { lastScroll.current = performance.now(); }}
          onTouchStart={(e) => {
            const el = scroller.current, t = e.touches[0];
            if (!el || !t || e.touches.length !== 1) { touch.current = null; return; }
            touch.current = { x: t.clientX, y: t.clientY, atEnd: el.scrollLeft >= el.scrollWidth - el.clientWidth - 2, restedMs: performance.now() - lastScroll.current };
          }}
          onTouchEnd={(e) => {
            const g = touch.current, t = e.changedTouches[0]; touch.current = null;
            if (!g || !t || !overscrollOpens({ atEnd: g.atEnd, restedMs: g.restedMs, dx: t.clientX - g.x, dy: t.clientY - g.y })) return;
            const id = freelAfterShowcase(all.map((x) => x.id));
            if (id) open(id);
          }}
          onTouchCancel={() => { touch.current = null; }}
          className="no-scrollbar flex snap-x snap-mandatory scroll-pl-5 gap-3 overflow-x-auto overscroll-x-contain px-5 md:scroll-pl-8 md:px-8 lg:scroll-pl-0 lg:px-0">
          {cards.map((x, i) => <div key={x.id} role="listitem" className="contents"><FreelCard post={x} live={active} eager={i < 2} onOpen={() => open(x.id)} /></div>)}
        </div>
      )}
    </div>
  );
}
