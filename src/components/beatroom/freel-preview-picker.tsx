import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { validCover } from "./freestyle-cover";
import { thumbSize } from "./freel-thumb";
import { fmt } from "./data";
import { PREVIEW_SECS, previewWindow } from "./freels";

/**
 * How a video freestyle appears on its Home Freels card: the cover image (vertical crop shown here) or a muted
 * 10-second loop from a start the author picks. `value` null = image; a number = loop start inside the saved video.
 * `offset` maps saved-video time onto the local recording (trim start + preroll).
 */
export function FreelPreviewPicker({ blob, offset = 0, duration, mirrored = false, cover, value, onChange, onCoverChange, disabled = false, label = "" }: { blob: Blob; offset?: number; duration: number; mirrored?: boolean; cover: string | null; value: number | null; onChange: (start: number | null) => void; onCoverChange: (cover: string | null) => void; disabled?: boolean; label?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [frameMode, setFrameMode] = useState(false);
  const [frameAt, setFrameAt] = useState(0);
  const [error, setError] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const captured = useRef<string | null>(null);
  useEffect(() => { const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  const loop = value !== null;
  const win = previewWindow(value, duration);
  const maxStart = Math.max(0, duration - PREVIEW_SECS);
  const from = offset + (frameMode && !loop ? frameAt : win.from), to = offset + win.to;
  const saveFrame = (v: HTMLVideoElement) => {
    if (!frameMode || loop || disabled || v.readyState < 2 || Math.abs(v.currentTime - from) > 0.15) return;
    try {
      const size = thumbSize(v.videoWidth, v.videoHeight);
      if (!size.w) return;
      const canvas = document.createElement("canvas"); canvas.width = size.w; canvas.height = size.h;
      const ctx = canvas.getContext("2d"); if (!ctx) return;
      if (mirrored) { ctx.translate(size.w, 0); ctx.scale(-1, 1); }
      ctx.drawImage(v, 0, 0, size.w, size.h);
      const image = canvas.toDataURL("image/jpeg", 0.72);
      if (!validCover(image)) { setError(true); return; }
      captured.current = image; setError(false); onCoverChange(image);
    } catch { setError(true); }
  };
  // Selecting a gallery image outside this picker exits frame selection without changing the saved still.
  useEffect(() => { if (frameMode && captured.current && cover !== captured.current) setFrameMode(false); }, [cover, frameMode]);
  // Follow the chosen start right away, then keep looping the same 10 seconds.
  useEffect(() => {
    const v = video.current; if (!v || !url) return;
    const seek = () => { try { v.currentTime = Math.max(0, from); } catch { /* metadata not ready */ } };
    if (v.readyState >= 1) seek(); else v.addEventListener("loadedmetadata", seek, { once: true });
    if (loop) void v.play().catch(() => {}); else v.pause();
    return () => v.removeEventListener("loadedmetadata", seek);
  }, [url, loop, from, frameMode]);
  const suffix = label ? ` for ${label}` : "";
  const tab = (on: boolean) => `press min-h-11 flex-1 rounded-full px-3 text-sm font-semibold transition disabled:opacity-50 ${on ? "bg-foreground text-background" : "text-muted-foreground"}`;
  return (
    <div data-freel-preview-picker data-mode={loop ? "video" : frameMode ? "frame" : "image"}>
      <p className="text-sm font-semibold">Freels card</p>
      <div className="mt-3 flex gap-3">
        <div className="relative aspect-[9/15] w-24 shrink-0 overflow-hidden rounded-2xl border border-border bg-surface-2" aria-label={`Freels card preview${suffix}`} role="img">
          {url && <video ref={video} src={url} muted playsInline preload="auto" tabIndex={-1} aria-hidden
            onSeeked={(e) => saveFrame(e.currentTarget)} onLoadedData={(e) => saveFrame(e.currentTarget)}
            onTimeUpdate={(e) => { if (!loop) return; const v = e.currentTarget; if (v.currentTime >= to - 0.05 || v.currentTime < from - 0.5) v.currentTime = Math.max(0, from); }}
            onEnded={(e) => { if (!loop) return; const v = e.currentTarget; v.currentTime = Math.max(0, from); void v.play().catch(() => {}); }}
            style={mirrored ? { transform: "scaleX(-1)" } : undefined} className="absolute inset-0 h-full w-full object-cover" />}
          {!loop && cover && <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />}
        </div>
        <div className="min-w-0 flex-1">
          <div role="group" aria-label={`Freels card type${suffix}`} className="flex rounded-full bg-surface-2 p-1">
            <Button variant="ghost" type="button" disabled={disabled} aria-label="Cover image" aria-pressed={!loop && !frameMode} onClick={() => { setFrameMode(false); onChange(null); }} className={tab(!loop && !frameMode)}>Image</Button>
            <Button variant="ghost" type="button" disabled={disabled} aria-label="Cover frame" aria-pressed={!loop && frameMode} onClick={() => { captured.current = null; setFrameMode(true); setFrameAt(loop ? win.from : frameAt); onChange(null); }} className={tab(!loop && frameMode)}>Frame</Button>
            <Button variant="ghost" type="button" disabled={disabled} aria-label="Video preview" aria-pressed={loop} onClick={() => { setFrameMode(false); if (!loop) onChange(0); }} className={tab(loop)}>Video</Button>
          </div>
          {!loop && frameMode && <><input type="range" aria-label={`Cover frame time${suffix}`} min={0} max={Math.max(0, duration - 0.05)} step={0.1} value={frameAt} disabled={disabled} onChange={(e) => setFrameAt(Number(e.target.value))} className="mt-3 h-8 w-full accent-primary" /><p className="text-xs tabular-nums text-muted-foreground">{fmt(Math.floor(frameAt))}</p></>}
          {error && <p role="alert" className="mt-2 text-xs text-primary">Couldn't capture this frame. Choose another frame.</p>}
          {loop && (maxStart > 0 ? <>
            <input type="range" aria-label={`Preview start${suffix}`} min={0} max={maxStart} step={0.1} value={win.from} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className="mt-3 h-8 w-full accent-[var(--primary)]" />
            <p className="text-xs tabular-nums text-muted-foreground">Loops {fmt(Math.floor(win.from))} – {fmt(Math.floor(win.to))}, without sound</p>
          </> : <p className="mt-2 text-xs leading-relaxed text-muted-foreground">This video is shorter than {PREVIEW_SECS} seconds, so the whole video loops, without sound.</p>)}
        </div>
      </div>
    </div>
  );
}
