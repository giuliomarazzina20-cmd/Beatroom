import { memo, useEffect, useRef } from "react";

/** Measure only the title's available space; hidden panels are remeasured on reveal. */
export const CallBeatTitle = memo(function CallBeatTitle({ title }: { title: string }) {
  const area = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const container = area.current, label = text.current;
    if (!container || !label) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let animation: Animation | undefined;
    let disposed = false;
    const measure = () => {
      animation?.cancel();
      animation = undefined;
      const distance = label.scrollWidth - container.clientWidth;
      if (motion.matches || container.clientWidth === 0 || distance <= 1) return;
      const travel = Math.max(3000, distance / 22 * 1000);
      const duration = 1800 + travel + 1400 + travel;
      animation = label.animate([
        { transform: "translateX(0)", offset: 0 },
        { transform: "translateX(0)", offset: 1800 / duration },
        { transform: `translateX(-${distance}px)`, offset: (1800 + travel) / duration },
        { transform: `translateX(-${distance}px)`, offset: (3200 + travel) / duration, easing: "ease-in-out" },
        { transform: "translateX(0)", offset: 1 },
      ], { duration, iterations: Infinity, easing: "linear" });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(label);
    motion.addEventListener("change", measure);
    void document.fonts.ready.then(() => { if (!disposed) measure(); });
    measure();
    return () => { disposed = true; observer.disconnect(); motion.removeEventListener("change", measure); animation?.cancel(); };
  }, [title]);
  return <span ref={area} className="block min-w-0 overflow-hidden text-xs font-semibold" data-call-beat-title>
    <span ref={text} className="block w-max whitespace-nowrap">{title}</span>
  </span>;
});