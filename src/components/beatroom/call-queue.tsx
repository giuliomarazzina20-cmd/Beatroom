import { useRef, useState } from "react";
import { ListPlus, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SWIPE_QUEUE_PX } from "./call-ui";

/** Swipe left→right to add to queue. Vertical scrolling stays native (touch-action: pan-y). */
export function SwipeRow({ enabled, onSwipe, children, className = "" }: { enabled: boolean; onSwipe: () => void; children: React.ReactNode; className?: string }) {
  const [dx, setDx] = useState(0);
  const st = useRef<{ x: number; y: number; id: number; lock: "h" | "v" | null } | null>(null);
  const swiped = useRef(false);
  const end = () => {
    if (st.current?.lock === "h" && dx >= SWIPE_QUEUE_PX) { onSwipe(); try { navigator.vibrate?.(10); } catch { /* optional */ } }
    st.current = null; setDx(0);
  };
  return (
    <div className={`relative overflow-hidden rounded-lg ${className}`}
      style={{ touchAction: "pan-y" }}
      onPointerDown={(e) => { if (!enabled || e.button > 0) return; swiped.current = false; st.current = { x: e.clientX, y: e.clientY, id: e.pointerId, lock: null }; }}
      onPointerMove={(e) => {
        const s = st.current; if (!s || s.id !== e.pointerId) return;
        const mx = e.clientX - s.x, my = e.clientY - s.y;
        if (!s.lock) { if (Math.abs(mx) < 8 && Math.abs(my) < 8) return; s.lock = mx > 0 && Math.abs(mx) > Math.abs(my) * 1.3 ? "h" : "v"; if (s.lock === "h") { swiped.current = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ } } }
        if (s.lock === "h") setDx(Math.max(0, Math.min(mx, 120)));
      }}
      onPointerUp={end} onPointerCancel={() => { st.current = null; setDx(0); }}
      onClickCapture={(e) => { if (swiped.current) { e.stopPropagation(); e.preventDefault(); swiped.current = false; } }}>
      <div aria-hidden className="absolute inset-y-0 left-0 flex items-center pl-3 text-primary" style={{ opacity: Math.min(1, dx / SWIPE_QUEUE_PX) }}>
        <ListPlus className={`h-5 w-5 transition-transform ${dx >= SWIPE_QUEUE_PX ? "scale-125" : ""}`} />
      </div>
      <div className="relative" style={{ transform: `translateX(${dx}px)`, transition: st.current ? "none" : "transform 200ms cubic-bezier(.22,1,.36,1)" }}>{children}</div>
    </div>
  );
}

/** Queue list with a drag handle (three lines) on each row; order is committed on release. */
export function ReorderList<T>({ items, keyOf, canDrag, onMove, render }: { items: T[]; keyOf: (t: T, i: number) => string; canDrag: boolean; onMove: (from: number, to: number) => void; render: (t: T, i: number, handle: React.ReactNode) => React.ReactNode }) {
  const [drag, setDrag] = useState<{ i: number; dy: number; h: number } | null>(null);
  const start = useRef(0);
  const target = drag ? Math.max(0, Math.min(items.length - 1, drag.i + Math.round(drag.dy / drag.h))) : -1;
  return (
    <>
      {items.map((t, i) => {
        let shift = 0;
        if (drag && i !== drag.i) { if (drag.i < i && i <= target) shift = -drag.h; else if (target <= i && i < drag.i) shift = drag.h; }
        const active = drag?.i === i;
        const handle = canDrag ? (
          <Button variant="ghost" size="icon" type="button" aria-label="Drag to reorder" title="Drag to reorder" className="grid h-9 w-9 shrink-0 cursor-grab place-items-center rounded-full text-foreground/70"
            style={{ touchAction: "none" }}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => { e.stopPropagation(); const row = e.currentTarget.closest("[data-reorder-row]") as HTMLElement | null; start.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); setDrag({ i, dy: 0, h: row?.offsetHeight || 50 }); try { navigator.vibrate?.(8); } catch { /* optional */ } }}
            onPointerMove={(e) => { if (drag?.i === i) setDrag({ ...drag, dy: e.clientY - start.current }); }}
            onPointerUp={() => { if (drag?.i === i) { if (target !== i) onMove(i, target); setDrag(null); } }}
            onPointerCancel={() => setDrag(null)}><Menu className="h-4 w-4" /></Button>
        ) : null;
        return (
          <div key={keyOf(t, i)} data-reorder-row className={`relative rounded-lg ${active ? "z-10 bg-surface-2 shadow-lg" : ""}`}
            style={{ transform: active && drag ? `translateY(${drag.dy}px) scale(1.02)` : `translateY(${shift}px)`, transition: active ? "none" : "transform 180ms cubic-bezier(.22,1,.36,1)" }}>
            {render(t, i, handle)}
          </div>
        );
      })}
    </>
  );
}
