import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Session } from "./data";
import { validCover } from "./freestyle-cover";
import { POST_QUERY } from "./freestyle-posts";
import { isVideoMime, recordingUrl } from "./recorder";

/** Width of the stored still: enough for a Home card and a profile cell, a few tens of kilobytes. */
export const THUMB_WIDTH = 360;
export const THUMB_MAX_HEIGHT = 640;
/** Frame used when the author chose no interval: just past the start, where the first frames are no longer black. */
export const THUMB_DEFAULT_AT = 0.1;

/** Size of the still for a video picture: never wider than THUMB_WIDTH nor taller than THUMB_MAX_HEIGHT, same proportions. */
export function thumbSize(w: number, h: number): { w: number; h: number } {
  if (!(w > 0 && h > 0)) return { w: 0, h: 0 };
  const scale = Math.min(1, THUMB_WIDTH / w, THUMB_MAX_HEIGHT / h);
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

/** One frame of a video (a local file or a signed address) as a small JPEG; null when the browser can't produce it. */
export function videoFrameThumb(src: Blob | string, at: number, timeoutMs = 8000): Promise<string | null> {
  if (typeof document === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const url = typeof src === "string" ? src : URL.createObjectURL(src);
    let done = false;
    const finish = (out: string | null) => {
      if (done) return; done = true; clearTimeout(timer);
      v.removeAttribute("src"); v.load();
      if (typeof src !== "string") URL.revokeObjectURL(url);
      resolve(out);
    };
    const grab = () => {
      if (done) return;
      try {
        const size = thumbSize(v.videoWidth, v.videoHeight);
        if (!size.w) return finish(null);
        const cv = document.createElement("canvas"); cv.width = size.w; cv.height = size.h;
        const g = cv.getContext("2d"); if (!g) return finish(null);
        g.drawImage(v, 0, 0, size.w, size.h);
        const out = cv.toDataURL("image/jpeg", 0.72);
        finish(validCover(out) ? out : null);
      } catch { finish(null); }
    };
    // A file that can't seek still yields the frame it has, rather than no thumbnail at all.
    const timer = setTimeout(() => { if (v.readyState >= 2) grab(); else finish(null); }, timeoutMs);
    v.muted = true; v.playsInline = true; v.preload = "auto";
    if (typeof src === "string") v.crossOrigin = "anonymous";
    v.addEventListener("error", () => finish(null));
    v.addEventListener("seeked", () => { if (v.readyState >= 2) grab(); else v.addEventListener("loadeddata", grab, { once: true }); });
    v.addEventListener("loadedmetadata", () => {
      const end = Number.isFinite(v.duration) && v.duration > 0 ? Math.max(0, v.duration - 0.05) : Infinity;
      try { v.currentTime = Math.min(Math.max(THUMB_DEFAULT_AT, at), end); } catch { /* the timeout takes the current frame */ }
    }, { once: true });
    v.src = url;
  });
}

const tried = new Set<string>();
/**
 * Freels posted before thumbnails existed: when their author sees them, the chosen frame is read from the saved
 * video once and stored, so every other viewer gets the thumbnail with the card.
 */
export function useThumbBackfill(posts: Session[], uid: string | null) {
  const qc = useQueryClient();
  const todo = posts.filter((p) => !!uid && p.ownerId === uid && isVideoMime(p.mime) && !p.thumb && !!p.audioPath && !tried.has(p.id));
  const key = todo.map((p) => p.id).join(",");
  useEffect(() => {
    if (!key || !uid) return;
    let off = false;
    void (async () => {
      let changed = false;
      for (const p of todo) {
        if (off) return;
        tried.add(p.id);
        const url = await recordingUrl(p.audioPath ?? "");
        const thumb = url ? await videoFrameThumb(url, p.previewStart ?? THUMB_DEFAULT_AT) : null;
        if (!thumb) continue;
        const { error } = await supabase.from("freestyles").update({ thumb_url: thumb }).eq("id", p.id).eq("user_id", uid);
        if (!error) changed = true;
      }
      if (changed) void qc.invalidateQueries({ queryKey: POST_QUERY });
    })();
    return () => { off = true; };
  }, [key, uid]); // eslint-disable-line react-hooks/exhaustive-deps
}
