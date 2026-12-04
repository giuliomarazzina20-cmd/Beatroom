import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { callWordCenter, clampWordCenter, isWordDrag, WORD_FLIP_MS, type Point, type Size } from "./word-prompt";

/**
 * Current freestyle word over the video. Two layers: the outer one owns position and dragging and is never remounted;
 * the inner one rolls the text, so a word change cannot interrupt a drag. Mount it inside the full video area.
 * `anchor="stop"` rests 16px above Solo's Stop button; `anchor="video"` rests at 67% of the video height.
 * `lockedAt` is the published Freel: same roll animation, one fixed place for every viewer.
 * The chosen position lives only in this mounted screen: it is local to the device and resets with a new session.
 */
export function WordPrompt({ word, anchor, lockedAt }: { word: string; anchor: "stop" | "video"; /** Published playback: fixed at this share of the area height, not draggable, taps fall through. */ lockedAt?: number }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [moved, setMoved] = useState<Point | null>(null);
  const [area, setArea] = useState<Size | null>(null), [size, setSize] = useState<Size | null>(null);
  const [shown, setShown] = useState({ word, prev: null as string | null });
  if (shown.word !== word) setShown({ word, prev: shown.word });
  useEffect(() => {
    if (!shown.prev) return;
    const t = window.setTimeout(() => setShown((s) => s.word === word ? { word, prev: null } : s), WORD_FLIP_MS);
    return () => clearTimeout(t);
  }, [shown.prev, word]);
  const measure = () => {
    const el = box.current, parent = el?.parentElement; if (!el || !parent) return;
    setArea((a) => a && a.w === parent.clientWidth && a.h === parent.clientHeight ? a : { w: parent.clientWidth, h: parent.clientHeight });
    setSize((s) => s && s.w === el.offsetWidth && s.h === el.offsetHeight ? s : { w: el.offsetWidth, h: el.offsetHeight });
  };
  useLayoutEffect(() => {
    const el = box.current, parent = el?.parentElement; if (!el || !parent) return;
    const ro = new ResizeObserver(measure); ro.observe(el); ro.observe(parent);
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Re-measure before paint on every word change, so a wider word is never drawn outside the video for a frame.
  useLayoutEffect(measure, [shown.word, shown.prev]); // eslint-disable-line react-hooks/exhaustive-deps
  const press = useRef<{ id: number; dx: number; dy: number; x: number; y: number; dragging: boolean } | null>(null);
  const dragged = useRef(false);
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const el = box.current, parent = el?.parentElement; if (!el || !parent) return;
    const r = el.getBoundingClientRect(), p = parent.getBoundingClientRect();
    // Offset from the word's centre to the grabbed point, so that point stays under the finger.
    press.current = { id: e.pointerId, dx: e.clientX - (r.left + r.width / 2 - p.left), dy: e.clientY - (r.top + r.height / 2 - p.top), x: e.clientX, y: e.clientY, dragging: false };
    dragged.current = false;
    try { el.setPointerCapture(e.pointerId); } catch { /* capture is best effort */ }
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = press.current, el = box.current, parent = el?.parentElement;
    if (!g || g.id !== e.pointerId || !el || !parent) return;
    if (!g.dragging && !isWordDrag(e.clientX - g.x, e.clientY - g.y)) return;
    g.dragging = true; dragged.current = true;
    setMoved(clampWordCenter({ x: e.clientX - g.dx, y: e.clientY - g.dy }, { w: el.offsetWidth, h: el.offsetHeight }, { w: parent.clientWidth, h: parent.clientHeight }));
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => { if (press.current?.id === e.pointerId) press.current = null; };
  // Before any drag the word follows its anchor in CSS; afterwards the chosen centre is kept, moved inward only when a wider word needs it.
  const at = moved && area && size ? clampWordCenter(moved, size, area) : moved ?? (anchor === "video" && area ? callWordCenter(area) : null);
  const style = at ? { left: at.x, top: at.y, transform: "translate(-50%, -50%)" }
    : anchor === "video" ? { left: "50%", top: "67%", transform: "translate(-50%, -50%)" }
    : { left: "50%", bottom: "calc(env(safe-area-inset-bottom) + 112px)", transform: "translateX(-50%)" };
  if (lockedAt !== undefined) return <div ref={box} data-word-prompt data-locked="" style={{ left: "50%", top: `${lockedAt * 100}%`, transform: "translate(-50%, -50%)" }}
    className="word-prompt pointer-events-none absolute z-[1] w-max max-w-[calc(100%-16px)] select-none">
    <div className="word-prompt-clip">
      {shown.prev && <span key={`out-${shown.prev}`} aria-hidden className="word-prompt-text word-prompt-out">{shown.prev}</span>}
      <span key={shown.word} data-word className={`word-prompt-text ${shown.prev ? "word-prompt-in" : ""}`}>{shown.word}</span>
    </div>
  </div>;
  return <div ref={box} data-word-prompt data-nogesture data-moved={moved ? "" : undefined} style={style}
    className="word-prompt absolute z-[1] w-max max-w-[calc(100%-16px)] cursor-grab touch-none select-none active:cursor-grabbing"
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
    // A tap falls through to the video's own tap handler; the click that ends a drag never reaches it.
    onClickCapture={(e) => { if (dragged.current) { dragged.current = false; e.stopPropagation(); e.preventDefault(); } }}>
    <div className="word-prompt-clip" aria-live="polite">
      {shown.prev && <span key={`out-${shown.prev}`} aria-hidden className="word-prompt-text word-prompt-out">{shown.prev}</span>}
      <span key={shown.word} data-word className={`word-prompt-text ${shown.prev ? "word-prompt-in" : ""}`}>{shown.word}</span>
    </div>
  </div>;
}

/** Call word: follows the shared beat's position, re-rendering only when the word changes. */
export function useTickedValue<T>(read: () => T, ms = 200): T {
  const fn = useRef(read); fn.current = read;
  const [value, setValue] = useState(() => read());
  useEffect(() => {
    const i = window.setInterval(() => setValue(fn.current()), ms);
    return () => clearInterval(i);
  }, [ms]);
  return value;
}
