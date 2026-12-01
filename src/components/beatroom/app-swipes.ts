import { useEffect, useRef } from "react";

type Point = { x: number; y: number };
export type SwipeKind = "next" | "back";
export const BACK_EDGE_PX = 28;

/** Direction, distance and dominance distinguish a deliberate swipe from taps/scrolling. */
export function completedSwipe(kind: SwipeKind, start: Point, end: Point): boolean {
  const dx = end.x - start.x, dy = end.y - start.y;
  return (kind === "next" ? -dx : dx) >= 64 && Math.abs(dx) > Math.abs(dy) * 1.5;
}

const BLOCKED = "input,textarea,select,[contenteditable=true],[role=slider],[data-nogesture],[data-swipe-ignore],video[controls],audio[controls]";
const SCOPE = "[data-swipe-back-scope],[role=dialog],[data-story-viewer]";
type Action = { kind: SwipeKind; scope: HTMLElement; control: HTMLElement; run: () => void };
type Gesture = { action: Action; id: number; start: Point; axis: "x" | "y" | null };

/** One touch arbiter, including portals; always invokes the screen's existing guarded action. */
export function useAppSwipes(nextBeat: () => void, tabBack: () => void, canTabBack: () => boolean) {
  const callbacks = useRef({ nextBeat, tabBack, canTabBack });
  callbacks.current = { nextBeat, tabBack, canTabBack };
  useEffect(() => {
    let gesture: Gesture | null = null;
    let suppressClickUntil = 0;
    const findAction = (target: EventTarget | null, x: number): Action | null => {
      if (!(target instanceof Element) || target.closest(BLOCKED)) return null;
      const mini = target.closest<HTMLElement>("[data-mini-player]");
      if (mini) {
        if (target.closest("button:not([data-mini-beat-content]),a")) return null;
        return { kind: "next", scope: mini, control: mini, run: () => callbacks.current.nextBeat() };
      }
      // A nested horizontal scroller retains its own gesture, even at the screen edge.
      for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
        if (el.matches("[role=slider],[data-swipe-ignore]")) return null;
        const overflow = getComputedStyle(el).overflowX;
        if ((overflow === "auto" || overflow === "scroll") && el.scrollWidth > el.clientWidth + 1) return null;
      }
      let scope = target.closest<HTMLElement>(SCOPE);
      if (!scope) return null;
      // A dialog label nested inside our Modal is content, not a separate dismissal boundary.
      if (scope.matches('[role="dialog"]') && !scope.hasAttribute("data-swipe-back-scope")) scope = scope.closest<HTMLElement>("[data-swipe-dismiss]") ?? scope;
      // On desktop the active screen starts after the sidebar; portals use their own edge.
      const edge = scope.getBoundingClientRect().left;
      if (x < edge || x > edge + BACK_EDGE_PX) return null;
      if (scope.hasAttribute("data-swipe-tab-back")) {
        if (!callbacks.current.canTabBack()) return null;
        return { kind: "back", scope, control: scope, run: () => callbacks.current.tabBack() };
      }
      const selector = scope.dataset["swipeBackSelector"];
      const fallback = scope.hasAttribute("data-story-viewer") ? 'button[aria-label="Close stories"]' : scope.matches('[role="dialog"]') ? 'button[aria-label="Close"],button[data-swipe-back]' : "[data-swipe-back]";
      const control = scope.hasAttribute("data-swipe-dismiss") ? scope : scope.querySelector<HTMLElement>(selector || fallback);
      // Never fall through to an underlying screen or bypass disabled actions.
      if (!control || control.matches(":disabled,[aria-disabled=true]") || !control.isConnected) return null;
      return { kind: "back", scope, control, run: () => control.click() };
    };
    const clear = () => { gesture = null; };
    const start = (e: TouchEvent) => {
      clear();
      suppressClickUntil = 0;
      if (e.touches.length !== 1 || (window.visualViewport?.scale ?? 1) > 1.01) return;
      const touch = e.touches[0]; if (!touch) return;
      const action = findAction(e.target, touch.clientX); if (!action) return;
      gesture = { action, id: touch.identifier, start: { x: touch.clientX, y: touch.clientY }, axis: null };
    };
    const move = (e: TouchEvent) => {
      const g = gesture; if (!g) return;
      if (e.touches.length !== 1) { clear(); return; }
      const touch = Array.from(e.touches).find(t => t.identifier === g.id); if (!touch) { clear(); return; }
      const dx = touch.clientX - g.start.x, dy = touch.clientY - g.start.y;
      if (!g.axis && Math.hypot(dx, dy) >= 10) g.axis = Math.abs(dx) > Math.abs(dy) * 1.5 ? "x" : "y";
      if (g.axis === "y") { clear(); return; }
      if (g.axis === "x") {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
      }
    };
    const end = (e: TouchEvent) => {
      const g = gesture; clear(); if (!g || e.touches.length) return;
      const touch = Array.from(e.changedTouches).find(t => t.identifier === g.id);
      if (!touch || g.axis !== "x" || !completedSwipe(g.action.kind, g.start, { x: touch.clientX, y: touch.clientY })) return;
      if (!g.action.scope.isConnected || !g.action.scope.getClientRects().length || !g.action.control.isConnected || g.action.control.matches(":disabled,[aria-disabled=true]")) return;
      // Touchend can otherwise synthesize a click that opens the player/activates the old screen.
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      g.action.run();
      suppressClickUntil = performance.now() + 450;
    };
    const click = (e: MouseEvent) => {
      const source = (e as MouseEvent & { sourceCapabilities?: { firesTouchEvents: boolean } }).sourceCapabilities;
      const touchGenerated = source?.firesTouchEvents || (e instanceof PointerEvent && e.pointerType === "touch");
      if (e.isTrusted && touchGenerated && e.detail > 0 && performance.now() < suppressClickUntil) { e.preventDefault(); e.stopPropagation(); }
    };
    // Existing pointer gestures (stories, waveforms, dragging) must not also handle an owned swipe.
    const pointer = (event: Event) => {
      if (!(event instanceof PointerEvent)) return;
      const e = event;
      if (e.pointerType !== "touch") return;
      if (e.type === "pointerdown") {
        if (!e.isPrimary) { clear(); return; }
        if ((window.visualViewport?.scale ?? 1) <= 1.01 && findAction(e.target, e.clientX)) e.stopPropagation();
      } else if (gesture) e.stopPropagation();
    };
    document.addEventListener("touchstart", start, { capture: true, passive: true });
    document.addEventListener("touchmove", move, { capture: true, passive: false });
    document.addEventListener("touchend", end, { capture: true, passive: false });
    document.addEventListener("touchcancel", clear, true);
    document.addEventListener("click", click, true);
    for (const event of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) document.addEventListener(event, pointer, true);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      document.removeEventListener("touchstart", start, true);
      document.removeEventListener("touchmove", move, true);
      document.removeEventListener("touchend", end, true);
      document.removeEventListener("touchcancel", clear, true);
      document.removeEventListener("click", click, true);
      for (const event of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) document.removeEventListener(event, pointer, true);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
    };
  }, []);
}