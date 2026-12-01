import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bookmark, Download, Loader2, Pause, Play, Star } from "lucide-react";
import type { Beat } from "./data";
import { useStore } from "./store";
import { Cover, Wave, beatIdx } from "./ui";
import { beatInfoRows, dismissesSheet, ratingLabel } from "./beat-info";

function ProducerLine({ b, large, tag }: { b: Beat; large?: boolean; tag?: string | undefined }) {
  const rating = ratingLabel(useStore().beatRating(b));
  return (
    <p className={`flex min-w-0 items-center gap-1.5 text-muted-foreground ${large ? "mt-1 text-base" : "mt-0.5 text-[13px]"}`}>
      <span className="truncate">Prod. {b.producer.replace("@", "")}</span>
      {rating && <span className="flex shrink-0 items-center gap-1 tabular-nums" aria-label={`Rating ${rating}`}><Star aria-hidden className={`${large ? "h-4 w-4" : "h-3 w-3"} text-primary`} fill="currentColor" />{rating}</span>}
      {tag && <span className="max-w-[50%] shrink-0 truncate rounded-full bg-purple/40 px-2 py-px text-[11px] font-semibold text-foreground">#{tag}</span>}
    </p>
  );
}

type RowProps = { b: Beat; as?: "li" | "div"; tag?: string | undefined; onPick?: (b: Beat) => void };

/** The beat row used by every beat list: artwork, title + producer + rating, then Save / Download / Play in fixed positions. */
export function HomeBeatRow({ b, onInfo, as: Tag = "li", tag, onPick }: RowProps & { onInfo: (b: Beat) => void }) {
  const s = useStore();
  const on = s.current?.id === b.id && s.playing;
  const isSaved = s.saved.has(b.id);
  return (
    <Tag className="flex min-h-[60px] min-w-0 items-center">
      <button onClick={() => onInfo(b)} aria-label={`${b.title}, beat info`} className="press flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-1 pr-1 text-left">
        <span className="relative shrink-0">
          <Cover index={beatIdx(b)} title={b.title} size={52} rounded="rounded-lg" src={b.cover ?? null} />
          {on && <span className="absolute inset-0 grid place-items-center rounded-lg bg-background/50"><Wave playing bars={4} tall={16} /></span>}
        </span>
        <span className="block min-w-0 flex-1">
          <span className={`block truncate font-display text-[15px] font-bold leading-tight ${on ? "text-primary" : ""}`}>{b.title}</span>
          <ProducerLine b={b} tag={tag} />
        </span>
      </button>
      <div className="flex shrink-0 items-center">
        <button onClick={() => s.toggleSave(b)} aria-label={isSaved ? "Remove from saved" : "Save"} aria-pressed={isSaved} className="press grid h-11 w-11 place-items-center rounded-full">
          <Bookmark className={`h-[22px] w-[22px] ${isSaved ? "text-primary" : "text-foreground"}`} fill={isSaved ? "currentColor" : "none"} />
        </button>
        <button onClick={() => s.download(b)} aria-label="Download" className="press grid h-11 w-11 place-items-center rounded-full">
          {s.downloading === b.id ? <Loader2 className="h-[22px] w-[22px] animate-spin text-muted-foreground" /> : <Download className={`h-[22px] w-[22px] ${s.downloads.has(b.id) ? "text-purple-light" : "text-foreground"}`} />}
        </button>
        <button onClick={() => { onPick?.(b); s.play(b); }} aria-label={on ? "Pause" : "Play"} className="press grid h-11 w-11 place-items-center rounded-full">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-foreground text-background">
            {on ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4 translate-x-px" fill="currentColor" />}
          </span>
        </button>
      </div>
    </Tag>
  );
}

/** Self-contained row for lists outside Home: owns its info panel. onPick reports a row that was opened or played. */
export function BeatListRow({ b, as = "div", tag, onPick }: RowProps) {
  const [info, setInfo] = useState(false);
  return (
    <>
      <HomeBeatRow b={b} as={as} tag={tag} {...(onPick ? { onPick } : {})} onInfo={() => { onPick?.(b); setInfo(true); }} />
      {info && <BeatInfoSheet b={b} onClose={() => setInfo(false)} />}
    </>
  );
}

/** Bottom panel with the selected beat's details; closes by dragging down, tapping the dimmed list or Escape. Never touches playback. */
export function BeatInfoSheet({ b, onClose }: { b: Beat; onClose: () => void }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [dy, setDy] = useState(0);
  const drag = useRef<{ id: number; y: number } | null>(null);
  useEffect(() => { setHost(document.body); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);
  if (!host) return null;
  const rows = beatInfoRows(b);
  const end = (e: React.PointerEvent) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (e.type === "pointerup" && dismissesSheet(e.clientY - d.y)) onClose(); else setDy(0);
  };
  return createPortal(
    <div data-swipe-back-scope data-swipe-dismiss className="fixed inset-0 z-50 flex items-end bg-background/70 lg:items-center lg:justify-center lg:p-8" onClick={onClose}>
      <div className="w-full md:mx-auto md:max-w-xl lg:max-w-lg" style={{ transform: `translateY(${dy}px)`, transition: drag.current ? "none" : "transform 200ms ease-out" }}>
        <div role="dialog" aria-modal="true" aria-label={`${b.title} info`} onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => { if (e.pointerType === "mouse" && e.button !== 0) return; drag.current = { id: e.pointerId, y: e.clientY }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already released */ } }}
          onPointerMove={(e) => { const d = drag.current; if (d && d.id === e.pointerId) setDy(Math.max(0, e.clientY - d.y)); }}
          onPointerUp={end} onPointerCancel={end}
          className="touch-none select-none rounded-t-3xl border-t border-border bg-surface px-6 pb-10 pt-3 safe-bottom animate-sheet-up lg:rounded-3xl lg:border lg:animate-fade-up">
          <div aria-hidden className="mx-auto mb-7 h-1 w-10 rounded-full bg-muted-foreground/50 lg:hidden" />
          <div className="flex items-center gap-4">
            <Cover index={beatIdx(b)} title={b.title} size={112} rounded="rounded-2xl" big src={b.cover ?? null} />
            <div className="min-w-0 flex-1">
              <h2 className="break-words font-display text-2xl font-bold leading-tight tracking-tight">{b.title}</h2>
              <ProducerLine b={b} large />
            </div>
          </div>
          {rows.length > 0 && (
            <dl className="mt-7 divide-y divide-border">
              {rows.map((r) => (
                <div key={r.label} className="flex items-baseline justify-between gap-4 py-3.5">
                  <dt className="text-base text-muted-foreground">{r.label}</dt>
                  <dd className="text-right text-base font-semibold tabular-nums">{r.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </div>, host);
}
