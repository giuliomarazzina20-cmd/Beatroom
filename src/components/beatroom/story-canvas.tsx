import { useRef, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { clampPosition, type StoryComposition, type StoryOverlay, type StoryBeat } from "@/lib/story-composition";
import { BEATS } from "./data";
import { Cover, beatIdx } from "./ui";

export function StoryLayers({ composition, editable = false, onChange, onEdit, onBeat }: { composition: StoryComposition; editable?: boolean; onChange?: (c: StoryComposition) => void; onEdit?: (o: StoryOverlay) => void; onBeat?: () => void }) {
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; start: { x: number; y: number }; item: StoryOverlay | StoryBeat; pointers: Map<number, { x: number; y: number }>; distance: number; angle: number; moved: boolean } | null>(null);
  const update = (id: string, item: StoryOverlay | StoryBeat) => onChange?.({ ...composition, overlays: composition.overlays.map(o => o.id === id ? item as StoryOverlay : o), beat: composition.beat?.id === id ? item as StoryBeat : composition.beat });
  const handlers = (item: StoryOverlay | StoryBeat, tap: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation(); if (!editable) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      if (!drag.current || drag.current.id !== item.id) drag.current = { id: item.id, start: { x: e.clientX, y: e.clientY }, item, pointers: new Map(), distance: 0, angle: 0, moved: false };
      const d = drag.current; d.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...d.pointers.values()]; if (a && b) { d.distance = Math.hypot(b.x - a.x, b.y - a.y); d.angle = Math.atan2(b.y - a.y, b.x - a.x); }
    },
    onPointerMove: (e: React.PointerEvent) => {
      const d = drag.current, r = frame.current?.getBoundingClientRect(); if (!editable || !d || d.id !== item.id || !r) return;
      d.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...d.pointers.values()];
      if (a && b && d.distance > 0) { d.moved = true; update(d.id, { ...d.item, size: Math.min(.16, Math.max(.03, d.item.size * Math.hypot(b.x - a.x, b.y - a.y) / d.distance)), rotation: Math.min(180, Math.max(-180, d.item.rotation + (Math.atan2(b.y - a.y, b.x - a.x) - d.angle) * 180 / Math.PI)) }); }
      else { const dx = e.clientX - d.start.x, dy = e.clientY - d.start.y; if (Math.hypot(dx, dy) > 5) d.moved = true; if (d.moved) update(d.id, { ...d.item, x: clampPosition(d.item.x + dx / r.width), y: clampPosition(d.item.y + dy / r.height) }); }
    },
    onPointerUp: (e: React.PointerEvent) => { e.stopPropagation(); const d = drag.current; if (!editable) return; if (d) { d.pointers.delete(e.pointerId); if (!d.pointers.size) { drag.current = null; if (!d.moved) tap(); } } },
    onPointerCancel: () => { drag.current = null; },
    onClick: (e: React.MouseEvent) => { e.stopPropagation(); if (!editable) tap(); },
  });
  const style = (item: StoryOverlay | StoryBeat): CSSProperties => ({ left: `${item.x * 100}%`, top: `${item.y * 100}%`, fontSize: `${item.size * 100}cqw`, transform: `translate(-50%, -50%) rotate(${item.rotation}deg)`, maxWidth: `${Math.min(item.x, 1 - item.x) * 200}%` });
  const beat = composition.beat && BEATS.find(b => b.id === `db:${composition.beat?.id}`);
  return <div ref={frame} data-story-layers className={`pointer-events-none absolute inset-0 ${editable ? "z-10" : ""}`}>
    {composition.overlays.map(o => <div key={o.id} role="button" tabIndex={editable ? 0 : -1} aria-label={editable ? `Edit text: ${o.text}` : undefined} {...handlers(o, () => onEdit?.(o))} onKeyDown={e => { if (editable && e.key === "Enter") onEdit?.(o); }}
      className={`story-text story-style-${o.style.toLowerCase()} story-color-${o.color} ${o.background ? "story-text-background" : ""} ${editable ? "pointer-events-auto cursor-move touch-none" : ""} absolute whitespace-pre-wrap break-words rounded-md px-2 py-1 leading-tight`}
      style={{ ...style(o), textAlign: o.align }}>{o.text}</div>)}
    {composition.beat?.artwork && <Button variant="ghost" aria-label="View attached beat" {...handlers(composition.beat, () => onBeat?.())} className="pointer-events-auto absolute h-auto touch-none gap-2 rounded-lg bg-surface/90 p-2 text-left text-foreground hover:bg-surface" style={{ ...style(composition.beat), width: `${composition.beat.size * 600}%` }}>
      {beat ? <Cover index={beatIdx(beat)} title={beat.title} src={beat.cover ?? null} size={40} rounded="rounded-md" /> : <span className="size-10 shrink-0 rounded-md bg-surface-2" />}
      <span className="min-w-0"><span className="block truncate text-xs font-semibold">{beat?.title ?? "Beat unavailable"}</span><span className="block truncate text-[10px] text-muted-foreground">{beat?.producer ?? ""}</span></span>
    </Button>}
  </div>;
}