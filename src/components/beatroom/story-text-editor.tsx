import { useState } from "react";
import { AlignCenter, AlignLeft, AlignRight, Check, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { STORY_COLORS, STORY_STYLES, type StoryOverlay } from "@/lib/story-composition";

export function StoryTextEditor({ overlay, onDone, onCancel, onDelete }: { overlay?: StoryOverlay; onDone: (o: StoryOverlay) => void; onCancel: () => void; onDelete: () => void }) {
  const [o, set] = useState<StoryOverlay>(overlay ?? { id: crypto.randomUUID(), text: "", style: "Classic", color: "light", background: false, align: "center", x: .5, y: .45, size: .065, rotation: 0 });
  return <div role="dialog" aria-label="Edit story text" className="absolute inset-0 z-40 flex flex-col bg-background/95 px-4 pt-[max(12px,env(safe-area-inset-top))]">
    <div className="flex items-center justify-between"><Button data-swipe-back variant="ghost" size="icon" aria-label="Cancel text edit" onClick={onCancel}><X /></Button><Button variant="ghost" disabled={!o.text.trim()} onClick={() => onDone({ ...o, text: o.text.trim() })}><Check />Done</Button></div>
    <textarea autoFocus aria-label="Story text" placeholder="Write something…" value={o.text} maxLength={500} onChange={e => set({ ...o, text: e.target.value })} className={`story-text story-style-${o.style.toLowerCase()} story-color-${o.color} ${o.background ? "story-text-background" : ""} my-4 min-h-24 flex-1 resize-none rounded-md bg-transparent p-4 text-2xl outline-none`} style={{ textAlign: o.align }} />
    <div className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto py-2">{STORY_STYLES.map(style => <Button key={style} variant={o.style === style ? "default" : "secondary"} className={`story-style-${style.toLowerCase()} shrink-0`} onClick={() => set({ ...o, style })}>{style}</Button>)}</div>
    <div className="flex flex-wrap items-center justify-center gap-2 py-2">{STORY_COLORS.map(color => <Button key={color} variant="ghost" aria-label={`Text color ${color}`} aria-pressed={o.color === color} className={`story-swatch-${color} size-7 rounded-full border-2 p-0 ${o.color === color ? "border-foreground" : "border-transparent"}`} onClick={() => set({ ...o, color })} />)}</div>
    <div className="flex items-center justify-between gap-2 pb-[max(16px,env(safe-area-inset-bottom))]">
      <Button variant={o.background ? "default" : "secondary"} size="icon" aria-label="Toggle text background" aria-pressed={o.background} onClick={() => set({ ...o, background: !o.background })}>A</Button>
      {(["left", "center", "right"] as const).map((align, i) => { const Icon = [AlignLeft, AlignCenter, AlignRight][i] ?? AlignCenter; return <Button key={align} variant={o.align === align ? "default" : "secondary"} size="icon" aria-label={`Align ${align}`} onClick={() => set({ ...o, align })}><Icon /></Button>; })}
      <input type="range" aria-label="Text size" min={.03} max={.16} step={.002} value={o.size} onChange={e => set({ ...o, size: Number(e.target.value) })} className="min-w-0 flex-1 accent-primary" />
      <Button variant="ghost" size="icon" aria-label="Delete text overlay" onClick={onDelete}><Trash2 /></Button>
    </div>
  </div>;
}