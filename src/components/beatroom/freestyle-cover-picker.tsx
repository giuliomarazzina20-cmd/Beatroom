import { useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, fileToDataUrl } from "./ui";
import { COVER_ERROR, COVER_MAX_PX, coverFileError, shownCover, validCover } from "./freestyle-cover";

/**
 * Cover preview + "Change cover" for one freestyle. `cover` null = the profile photo default.
 * Cancelling the device picker fires nothing, so the current choice and every other field stay.
 */
export function CoverPicker({ cover, onChange, name, photo, disabled = false, label = "Cover", size = 56 }: { cover: string | null; onChange: (cover: string | null) => void; name: string; photo: string | null; disabled?: boolean; label?: string; size?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const pick = async (file: File) => {
    const problem = coverFileError(file);
    if (problem) { setError(problem); return; }
    setReading(true); setError(null);
    try {
      const url = await fileToDataUrl(file, COVER_MAX_PX);
      if (!validCover(url)) throw new Error("cover");
      onChange(url);
    } catch { setError(COVER_ERROR); }
    finally { setReading(false); }
  };
  return (
    <div data-cover-picker data-custom={cover ? "true" : "false"}>
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={name} photo={shownCover(cover, photo)} size={size} />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" disabled={disabled || reading} aria-label={`Change cover${label === "Cover" ? "" : ` for ${label}`}`} onClick={() => input.current?.click()} className="h-11 rounded-full px-4 text-sm"><ImagePlus className="h-4 w-4" />Change cover</Button>
          {cover && <Button type="button" variant="ghost" disabled={disabled || reading} aria-label={`Use profile photo${label === "Cover" ? "" : ` for ${label}`}`} onClick={() => { setError(null); onChange(null); }} className="h-11 rounded-full px-3 text-sm text-muted-foreground">Use profile photo</Button>}
        </div>
      </div>
      {error && <p role="alert" className="mt-1.5 text-xs text-primary">{error}</p>}
      <input ref={input} type="file" accept="image/*" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void pick(f); }} />
    </div>
  );
}
