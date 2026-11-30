import { memo, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { barMarkers, peakFraction } from "./solo-waveform";

type Props = {
  beatPeaks: number[];
  voicePeaks: (number | null)[];
  bars: number;
  beatSec: number;
  /** Actual media timeline, including a partial final bar. */
  duration?: number | undefined;
  /** Playhead position on the take timeline (seconds). */
  position: number;
  height?: number;
  /** Voice timing shift in seconds (positive = later). Picture only; peaks stay unchanged. */
  voiceShift?: number;
  /** Optional live value of the open column (visual release only). */
  liveIndex?: number;
  liveValue?: number | undefined;
  trim?: { start: number; end: number };
  onTrim?: (edge: "start" | "end", seconds: number) => void;
  onSeek?: (seconds: number) => void;
  disabled?: boolean;
  /** Recording look: bars straight on the screen, no box, centre line or bar numbers. */
  plain?: boolean;
};

/** One column per beat: beat upward (top half), voice downward (bottom half), white playhead. */
export const MirroredWaveform = memo(function MirroredWaveform(p: Props) {
  const height = p.height ?? 100;
  const span = Math.max(.001, p.duration ?? p.bars * 4 * p.beatSec);
  const total = Math.max(1, Math.ceil(span / p.beatSec));
  const lastFraction = Math.max(.001, span / p.beatSec - (total - 1));
  const columns = total > 1 ? `repeat(${total - 1}, 1fr) ${lastFraction}fr` : `${lastFraction}fr`;
  const pad = p.plain ? 1 : 8;
  const half = height / 2 - pad;
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<"start" | "end" | "seek" | null>(null);
  const pct = (s: number) => `${Math.max(0, Math.min(100, (s / span) * 100))}%`;
  const at = (clientX: number) => {
    const r = box.current?.getBoundingClientRect(); if (!r || !r.width) return 0;
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * span;
  };
  const down = (kind: "start" | "end" | "seek") => (e: PointerEvent) => {
    if (p.disabled || (kind === "seek" ? !p.onSeek : !p.onTrim)) return;
    e.stopPropagation(); drag.current = kind; (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    if (kind === "seek") p.onSeek?.(at(e.clientX));
  };
  const move = (e: PointerEvent) => {
    const k = drag.current; if (!k) return;
    if (k === "seek") p.onSeek?.(at(e.clientX)); else p.onTrim?.(k, at(e.clientX));
  };
  const up = () => { drag.current = null; };
  const key = (edge: "start" | "end") => (e: KeyboardEvent) => {
    if (!p.trim || !p.onTrim) return;
    const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0; if (!d) return;
    e.preventDefault(); p.onTrim(edge, p.trim[edge] + d * p.beatSec);
  };
  const playedBeats = p.position / p.beatSec;
  const bar = (frac: number | null) => frac === null ? 0 : Math.max(2, frac * half);
  return <div className="select-none">
    <div className="mb-2 flex items-center gap-4 text-xs"><span className="flex items-center gap-1.5 text-muted-foreground"><span className="h-2 w-2 rounded-full bg-muted-foreground" />Beat</span><span className="flex items-center gap-1.5 text-primary"><span className="h-2 w-2 rounded-full bg-primary" />Your voice</span></div>
    <div ref={box} aria-label="Waveform" role={p.onSeek ? "slider" : undefined} aria-valuemin={p.onSeek ? 0 : undefined} aria-valuemax={p.onSeek ? Math.round(span) : undefined} aria-valuenow={p.onSeek ? Math.round(p.position) : undefined}
      className={`relative touch-none ${p.plain ? "" : "overflow-hidden rounded-xl border border-border bg-surface"}`} style={{ height }}
      onPointerDown={down("seek")} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {!p.plain && <div className="absolute inset-x-0 top-1/2 h-px bg-border" />}
      <div className={`absolute grid items-end ${p.plain ? "inset-x-0" : "inset-x-1"}`} style={{ top: pad, height: half, gridTemplateColumns: columns }}>
        {Array.from({ length: total }, (_, i) => <div key={i} className="flex h-full items-end justify-center"><span className={`block rounded-full ${i < playedBeats ? "bg-foreground/70" : p.plain ? "bg-muted-foreground/60" : "bg-muted-foreground/30"}`} style={{ width: "min(3px, 70%)", height: bar(peakFraction(p.beatPeaks[i] ?? null)) }} /></div>)}
      </div>
      <div className={`absolute ${p.plain ? "inset-x-0" : "inset-x-1"}`} style={{ bottom: pad, height: half }}>
        <div className="grid h-full items-start" style={{ gridTemplateColumns: columns, transform: p.voiceShift ? `translateX(${(p.voiceShift / span) * 100}%)` : undefined }}>
          {Array.from({ length: total }, (_, i) => { const v = i === p.liveIndex && p.liveValue !== undefined ? Math.max(p.liveValue, 0) : p.voicePeaks[i] ?? null; const h = bar(peakFraction(v)); return <div key={i} className="flex h-full items-start justify-center">{h > 0 && <span className="block rounded-full bg-primary" style={{ width: "min(3px, 70%)", height: h }} />}</div>; })}
        </div>
      </div>
      {!p.plain && barMarkers(p.bars).filter((b) => (b - 1) * 4 * p.beatSec < span).map((b) => <span key={b} className="pointer-events-none absolute top-0.5 text-[9px] tabular-nums text-muted-foreground/70" style={{ left: `calc(${pct((b - 1) * 4 * p.beatSec)} + 4px)` }}>{b}</span>)}
      {p.trim && <>
        <div className="pointer-events-none absolute inset-y-0 left-0 bg-background/70" style={{ width: pct(p.trim.start) }} />
        <div className="pointer-events-none absolute inset-y-0 right-0 bg-background/70" style={{ left: pct(p.trim.end) }} />
        {(["start", "end"] as const).map((edge) => <div key={edge} role="slider" tabIndex={p.disabled ? -1 : 0} aria-label={edge === "start" ? "Trim start" : "Trim end"} aria-valuemin={0} aria-valuemax={Math.round(span * 10) / 10} aria-valuenow={Math.round((p.trim?.[edge] ?? 0) * 10) / 10}
          className="absolute inset-y-0 z-10 flex w-11 -translate-x-1/2 cursor-ew-resize justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring" style={{ left: pct(p.trim?.[edge] ?? 0) }}
          onPointerDown={down(edge)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key(edge)}>
          <span className="h-full w-1 rounded-full bg-foreground" /><span className="absolute top-1/2 h-6 w-2.5 -translate-y-1/2 rounded-full bg-foreground" />
        </div>)}
      </>}
      <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground" style={{ left: pct(p.position) }} />
    </div>
  </div>;
});
