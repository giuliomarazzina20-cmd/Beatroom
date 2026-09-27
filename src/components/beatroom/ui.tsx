import type { CSSProperties, ReactNode } from "react";
import logo from "@/assets/beatroom-logo.png";
import type { Beat } from "./data";

export const LOGO = logo;

export function Logo({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return <img src={logo} alt="Beat Room" draggable={false} className={className} style={style} />;
}

const COVER_STYLES: string[] = [
  "radial-gradient(circle at 30% 20%, var(--primary), oklch(0.2 0.08 26) 55%, var(--background))",
  "linear-gradient(160deg, var(--surface-2), var(--background) 70%)",
  "linear-gradient(135deg, var(--primary) 0%, oklch(0.3 0.12 26) 60%, var(--background))",
  "repeating-linear-gradient(45deg, var(--surface) 0 8px, var(--surface-2) 8px 16px)",
  "radial-gradient(circle at 70% 80%, oklch(0.45 0.18 26), var(--background) 60%)",
  "conic-gradient(from 200deg, var(--background), var(--surface-2), var(--primary), var(--background))",
  "linear-gradient(0deg, var(--background), var(--surface-2))",
  "radial-gradient(circle at 50% 50%, var(--surface-2) 0 20%, var(--primary) 21% 23%, var(--background) 24%)",
];

export function Cover({ index, title, size = 56, rounded = "rounded-xl", big = false }: { index: number; title: string; size?: number | string; rounded?: string; big?: boolean }) {
  return (
    <div
      className={`relative shrink-0 overflow-hidden ${rounded} border border-border`}
      style={{ width: size, height: size, background: COVER_STYLES[index % COVER_STYLES.length] }}
    >
      {index % 3 === 1 && (
        <div className="absolute inset-x-2 bottom-2 flex h-1/3 items-end gap-[2px]">
          {Array.from({ length: 14 }).map((_, i) => (
            <span key={i} className="flex-1 rounded-full bg-primary" style={{ height: `${25 + ((i * 37) % 75)}%` }} />
          ))}
        </div>
      )}
      <span
        className={`absolute left-2 top-2 right-2 font-display font-bold uppercase leading-none tracking-tight text-foreground ${big ? "text-lg" : "text-[8px]"}`}
      >
        {title}
      </span>
    </div>
  );
}

export function Avatar({ name, size = 44, active = false, className = "" }: { name: string; size?: number; active?: boolean; className?: string }) {
  const initials = name.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase();
  return (
    <div
      className={`grid shrink-0 place-items-center rounded-full bg-surface-2 font-display font-semibold text-foreground ${active ? "ring-2 ring-primary" : "ring-1 ring-border"} ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.34, background: "linear-gradient(145deg, var(--surface-2), var(--surface))" }}
    >
      {initials}
    </div>
  );
}

export function Wave({ playing, bars = 18, className = "", tall = 20 }: { playing: boolean; bars?: number; className?: string; tall?: number }) {
  return (
    <div className={`flex items-center gap-[3px] ${className}`} style={{ height: tall }}>
      {Array.from({ length: bars }).map((_, i) => (
        <span
          key={i}
          className={`w-[3px] origin-center rounded-full ${playing ? "bg-primary" : "bg-muted-foreground/50"}`}
          style={{
            height: `${35 + ((i * 53) % 65)}%`,
            animation: playing ? `br-bar ${0.6 + (i % 5) * 0.12}s ease-in-out ${i * 0.05}s infinite` : "none",
            transform: playing ? undefined : "scaleY(0.5)",
          }}
        />
      ))}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between px-5">
      <h2 className="font-display text-xl font-bold tracking-tight">{children}</h2>
      {action && <span className="text-xs text-muted-foreground">{action}</span>}
    </div>
  );
}

export function BeatCoverIndex(b: Beat, all: Beat[]) {
  return all.findIndex((x) => x.id === b.id);
}
