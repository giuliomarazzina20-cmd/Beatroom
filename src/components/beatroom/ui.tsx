import { createPortal } from "react-dom";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Bookmark, ChevronLeft, Download, Loader2, Play, Pause, Check } from "lucide-react";
import logo from "@/assets/beatroom-logo.png";
import { BEATS, type Beat } from "./data";
import { useStore } from "./store";

export function Logo({ className = "", style, splashTarget }: { className?: string; style?: CSSProperties; splashTarget?: boolean }) {
  return <img src={logo} alt="Beat Room" draggable={false} className={className} style={style} data-splash-target={splashTarget ? "" : undefined} />;
}

const COVER_STYLES: string[] = [
  "radial-gradient(circle at 30% 20%, var(--primary), oklch(0.2 0.08 26) 55%, var(--background))",
  "linear-gradient(160deg, var(--surface-2), var(--background) 70%)",
  "linear-gradient(135deg, var(--primary) 0%, oklch(0.3 0.12 26) 60%, var(--background))",
  "repeating-linear-gradient(45deg, var(--surface) 0 8px, var(--surface-2) 8px 16px)",
  "radial-gradient(circle at 70% 80%, var(--purple), var(--background) 60%)",
  "conic-gradient(from 200deg, var(--background), var(--surface-2), var(--primary), var(--background))",
  "linear-gradient(0deg, var(--background), var(--surface-2))",
  "radial-gradient(circle at 50% 50%, var(--surface-2) 0 20%, var(--primary) 21% 23%, var(--background) 24%)",
  "linear-gradient(150deg, oklch(0.3 0.12 26), var(--purple) 120%)",
];

export const beatIdx = (b: Beat) => Math.max(0, BEATS.findIndex((x) => x.id === b.id));

export function Cover({ index, title, size = 56, rounded = "rounded-xl", big = false, src }: { index: number; title: string; size?: number | string; rounded?: string; big?: boolean; src?: string | null }) {
  const img = src ?? (BEATS[index]?.title === title ? BEATS[index]?.cover : null);
  if (img) return <div className={`relative shrink-0 overflow-hidden ${rounded} border border-border bg-surface`} style={{ width: size, height: size }}><img src={img} alt="" className="h-full w-full object-cover object-center" /></div>;
  return (
    <div className={`relative shrink-0 overflow-hidden ${rounded} border border-border`} style={{ width: size, height: size, background: COVER_STYLES[index % COVER_STYLES.length] }}>
      {index % 3 === 1 && (
        <div className="absolute inset-x-2 bottom-2 flex h-1/3 items-end gap-[2px]">
          {Array.from({ length: 14 }).map((_, i) => <span key={i} className="flex-1 rounded-full bg-primary" style={{ height: `${25 + ((i * 37) % 75)}%` }} />)}
        </div>
      )}
      <span className={`absolute left-2 top-2 right-2 font-display font-bold uppercase leading-none tracking-tight text-foreground ${big ? "text-lg" : "text-[8px]"}`}>{title}</span>
    </div>
  );
}

export function Avatar({ name, size = 44, active = false, className = "", photo }: { name: string; size?: number; active?: boolean; className?: string; photo?: string | null }) {
  const initials = name.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase();
  return (
    <div className={`grid shrink-0 place-items-center overflow-hidden rounded-full font-display font-semibold text-foreground ${active ? "ring-2 ring-primary" : "ring-1 ring-border"} ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.34, background: "linear-gradient(145deg, var(--surface-2), var(--surface))" }}>
      {photo ? <img src={photo} alt="" draggable={false} className="aspect-square h-full w-full object-cover object-center" /> : initials}
    </div>
  );
}

export function Wave({ playing, bars = 18, className = "", tall = 20, color = "bg-primary" }: { playing: boolean; bars?: number; className?: string; tall?: number; color?: string }) {
  return (
    <div className={`flex items-center gap-[3px] ${className}`} style={{ height: tall }}>
      {Array.from({ length: bars }).map((_, i) => (
        <span key={i} className={`w-[3px] origin-center rounded-full ${playing ? color : "bg-muted-foreground/50"}`}
          style={{ height: `${35 + ((i * 53) % 65)}%`, animation: playing ? `br-bar ${0.6 + (i % 5) * 0.12}s ease-in-out ${i * 0.05}s infinite` : "none", transform: playing ? undefined : "scaleY(0.5)" }} />
      ))}
    </div>
  );
}

export function SectionTitle({ children, action, onAction }: { children: ReactNode; action?: string; onAction?: () => void }) {
  return (
    <div className="mb-3 flex items-end justify-between px-5 md:px-8 lg:px-0">
      <h2 className="font-display text-xl font-bold tracking-tight">{children}</h2>
      {action && <button onClick={onAction} className="press text-xs font-semibold text-muted-foreground">{action}</button>}
    </div>
  );
}

export function Chip({ children, purple }: { children: ReactNode; purple?: boolean }) {
  return <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${purple ? "bg-purple/20 text-purple-light" : "bg-surface-2 text-muted-foreground"}`}>{children}</span>;
}

export function Screen({ title, onBack, children, right, sub, keyboardSafe = false }: { title?: string; onBack: () => void; children: ReactNode; right?: ReactNode; sub?: string; keyboardSafe?: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!keyboardSafe) return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const el = frame.current;
      // Leave pinch-to-zoom alone; only follow the keyboard-sized viewport.
      if (!el || viewport.scale !== 1) return;
      el.style.height = `${viewport.height}px`;
      el.style.top = `${viewport.offsetTop}px`;
      const active = document.activeElement;
      if (active instanceof HTMLElement && el.contains(active) && active.matches("input, textarea")) {
        requestAnimationFrame(() => {
          const bounds = scroll.current?.getBoundingClientRect();
          const field = active.getBoundingClientRect();
          if (bounds && scroll.current && field.bottom > bounds.bottom - 16) scroll.current.scrollTop += field.bottom - bounds.bottom + 16;
        });
      }
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => { viewport.removeEventListener("resize", update); viewport.removeEventListener("scroll", update); };
  }, [keyboardSafe]);
  const content = (
    <div ref={frame} data-swipe-back-scope className={`${keyboardSafe ? "fixed inset-x-0 top-0 h-dvh z-40 overflow-x-hidden" : "absolute inset-0 z-20 animate-fade-up"} flex flex-col bg-background safe-top`}>
      <div className="flex items-center justify-between px-3 py-2">
        <button data-swipe-back onClick={onBack} aria-label="Back" className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><ChevronLeft className="h-5 w-5" /></button>
        {right ?? <span className="w-10" />}
      </div>
      <div ref={scroll} className="no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y">
        <div className="mx-auto w-full max-w-6xl md:px-4">
        {title && <h1 className="px-5 pt-2 font-display text-3xl font-bold tracking-tight">{title}</h1>}
        {sub && <p className="px-5 pt-1 text-sm text-muted-foreground">{sub}</p>}
        {children}
        </div>
      </div>
    </div>
  );
  return keyboardSafe ? <Overlay>{content}</Overlay> : content;
}

export function useIsDesktop() {
  const [d, setD] = useState(false);
  useEffect(() => { const m = window.matchMedia("(min-width: 1024px)"); const f = () => setD(m.matches); f(); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  return d;
}

/** Renders overlays at body level so a transformed/scrolling parent can't hide or clip them; locks background scroll. */
function Overlay({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => { setEl(document.body); }, []);
  return el ? createPortal(children, el) : null;
}

export function Sheet({ onClose, children, title }: { onClose: () => void; children: ReactNode; title?: string }) {
  return (
    <Overlay><div data-swipe-back-scope data-swipe-dismiss className="fixed inset-0 z-50 flex items-end bg-background/70 backdrop-blur-[2px] lg:items-center lg:justify-center lg:p-8" onClick={onClose}>
      <div className="no-scrollbar max-h-[88dvh] w-full touch-pan-y overflow-y-auto overscroll-contain rounded-t-3xl border-t border-border bg-surface p-5 safe-bottom animate-sheet-up md:mx-auto md:max-w-xl lg:max-w-lg lg:rounded-3xl lg:border lg:animate-fade-up" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-muted-foreground/40 lg:hidden" />
        {title && <h2 className="mb-3 font-display text-2xl font-bold">{title}</h2>}
        {children}
      </div>
    </div></Overlay>
  );
}

export function Modal({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <Overlay><div data-swipe-back-scope data-swipe-dismiss className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-6 backdrop-blur-sm animate-fade-up" onClick={onClose}>
      <div className="no-scrollbar max-h-[90dvh] w-full max-w-md touch-pan-y overflow-y-auto overscroll-contain rounded-3xl border border-border bg-surface p-6" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div></Overlay>
  );
}

export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-purple" : "bg-muted-foreground/40"}`}>
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-foreground transition-all ${on ? "left-6" : "left-1"}`} />
    </button>
  );
}

export function CheckBox({ on, disabled }: { on: boolean; disabled?: boolean }) {
  return (
    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 transition ${on ? "border-purple bg-purple" : "border-muted-foreground/50"} ${disabled ? "opacity-40" : ""}`}>
      {on && <Check className="h-4 w-4" strokeWidth={3} />}
    </span>
  );
}

export function PlayBtn({ on, onClick, size = 40 }: { on: boolean; onClick: () => void; size?: number }) {
  return (
    <button onClick={onClick} aria-label={on ? "Pause" : "Play"} className={`press grid shrink-0 place-items-center rounded-full ${on ? "bg-primary text-primary-foreground" : "bg-foreground text-background"}`} style={{ width: size, height: size }}>
      {on ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4 translate-x-px" fill="currentColor" />}
    </button>
  );
}

export function BeatRow({ b, pill, onSelect, selected, noProducerLink, onPreview }: { b: Beat; pill?: boolean; onSelect?: () => void; selected?: boolean; noProducerLink?: boolean; onPreview?: () => void }) {
  const s = useStore();
  const isCur = s.current?.id === b.id;
  const on = isCur && s.playing;
  const r = s.beatRating(b);
  return (
    <div className={`flex w-full max-w-full items-center gap-2.5 overflow-hidden ${pill ? `rounded-2xl border bg-surface p-2 pr-2.5 transition-colors hover:bg-surface-2 ${selected ? "border-purple" : isCur ? "border-primary/40" : "border-border"}` : "px-5 py-2"}`}>
      <button onClick={onSelect ?? (() => s.play(b))} className="press relative shrink-0">
        <Cover index={beatIdx(b)} title={b.title} size={52} />
        {on && <span className="absolute inset-0 grid place-items-center rounded-xl bg-background/50"><Wave playing bars={4} tall={16} /></span>}
      </button>
      <div className="min-w-0 flex-1 cursor-pointer" onClick={onSelect ?? (() => s.play(b))}>
        <button onClick={(e) => { if (onSelect) return; e.stopPropagation(); s.push({ k: "beat", id: b.id }); }} className={`block max-w-full truncate text-left font-display text-[15px] font-bold leading-tight hover:underline ${isCur ? "text-primary" : ""}`}>{b.title}</button>
        <button disabled={noProducerLink} onClick={(e) => { e.stopPropagation(); s.push({ k: "producer", name: b.producer }); }} className="mt-0.5 block max-w-full truncate text-left text-xs font-semibold text-foreground/85 underline-offset-2 enabled:hover:underline">
          Prod. {b.producer.replace("@", "")}
        </button>
        <p className="mt-0.5 truncate text-[11px] text-muted-foreground"><span className="text-primary">★</span> {r.avg.toFixed(1)} · {r.count} · {b.genre}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <div className="flex items-center">
          <button className="press p-1" onClick={() => s.toggleSave(b)} aria-label="Save">
            <Bookmark className={`h-[18px] w-[18px] ${s.saved.has(b.id) ? "text-primary" : "text-muted-foreground"}`} fill={s.saved.has(b.id) ? "currentColor" : "none"} />
          </button>
          <button className="press p-1" onClick={() => s.download(b)} aria-label="Download">
            {s.downloading === b.id ? <Loader2 className="h-[18px] w-[18px] animate-spin text-muted-foreground" /> : <Download className={`h-[18px] w-[18px] ${s.downloads.has(b.id) ? "text-purple-light" : "text-muted-foreground"}`} />}
          </button>
        </div>
        <p className="whitespace-nowrap pr-1 text-[11px] font-semibold tabular-nums text-muted-foreground"><span className="text-purple-light">{b.bpm} BPM</span> · {b.duration}</p>
      </div>
      <PlayBtn on={on} onClick={onPreview ?? (() => s.play(b))} size={onPreview ? 44 : 40} />
    </div>
  );
}

export function ProgressRing({ size, progress, color, children }: { size: number; progress: number; color: string; children: ReactNode }) {
  const r = size / 2 - 4, c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={4} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={4} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - progress)} style={{ transition: "stroke-dashoffset 120ms linear" }} />
      </svg>
      {children}
    </div>
  );
}

export function Silhouette({ className = "" }: { className?: string }) {
  return (
    <div className={`absolute inset-0 overflow-hidden ${className}`} style={{ background: "radial-gradient(ellipse at 50% 30%, var(--surface-2), var(--background) 80%)" }}>
      <div className="absolute left-1/2 top-[22%] aspect-square w-[34%] -translate-x-1/2 rounded-full bg-muted" />
      <div className="absolute bottom-0 left-1/2 h-[38%] w-[78%] -translate-x-1/2 rounded-t-[50%] bg-muted" />
    </div>
  );
}

/** Resizes the photo and converts it to a data URL, so it stays saved locally */
export function fileToDataUrl(f: File, max = 320): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src); res(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = rej; img.src = URL.createObjectURL(f);
  });
}

export const validUsername = (u: string) => (!u.trim() ? "Enter a username" : u.length < 3 ? "At least 3 characters" : u.length > 24 ? "Maximum 24 characters" : !/^[A-Za-z0-9._]+$/.test(u) ? "Only letters, numbers, dots and underscores" : null);

export function Stars({ value, onChange, size = 34 }: { value: number; onChange?: ((v: number) => void) | undefined; size?: number }) {
  return (
    <div className="flex items-center gap-1.5" role="radiogroup">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} stars`} disabled={!onChange} onClick={() => onChange?.(value === n ? 0 : n)} className="press">
          <svg width={size} height={size} viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill={n <= value ? "var(--primary)" : "none"} stroke={n <= value ? "var(--primary)" : "var(--muted-foreground)"} strokeWidth={1.6} strokeLinejoin="round" /></svg>
        </button>
      ))}
    </div>
  );
}
