import { CAPTION_MAX } from "./freels";

/** Optional caption written before posting; hashtags are simply typed inside it. Shared by Solo Review and post-call recordings. */
export function CaptionField({ value, onChange, disabled = false, label = "" }: { value: string; onChange: (text: string) => void; disabled?: boolean; label?: string }) {
  return (
    <div data-caption-field>
      <textarea value={value} maxLength={CAPTION_MAX} rows={2} disabled={disabled} placeholder="Aggiungi una didascalia…" aria-label={label ? `Caption for ${label}` : "Caption"}
        onChange={(e) => onChange(e.target.value)}
        className="block max-h-40 min-h-[4.5rem] w-full resize-none rounded-xl bg-surface-2 px-3 py-2.5 text-base leading-snug outline-none placeholder:text-muted-foreground focus:ring-1 focus:ring-primary disabled:opacity-60 [field-sizing:content]" />
      <p className="mt-1 flex justify-between gap-3 text-xs text-muted-foreground"><span>Optional. Add hashtags with #.</span><span className="tabular-nums">{[...value].length}/{CAPTION_MAX}</span></p>
    </div>
  );
}
