/**
 * Lock-screen / Control Center metadata via the Media Session API.
 * Shows the real beat cover, title and producer; falls back to the app icon.
 */
const artCache = new Map<string, string>();

/** Data-URL covers are re-encoded to a square 512px PNG blob (iOS shows these reliably). */
async function artFor(cover: string | null | undefined): Promise<string> {
  const fallback = `${location.origin}/icon-512.png`;
  if (!cover) return fallback;
  if (!cover.startsWith("data:")) return cover;
  const hit = artCache.get(cover); if (hit) return hit;
  try {
    const img = new Image();
    img.src = cover;
    await img.decode();
    const c = document.createElement("canvas"); c.width = c.height = 512;
    const x = c.getContext("2d")!;
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    x.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 512, 512);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    if (!blob) return fallback;
    const url = URL.createObjectURL(blob);
    artCache.set(cover, url);
    return url;
  } catch { return fallback; }
}

export type NowPlaying = { id: string; title: string; artist: string; cover?: string | null };
let lastId = "";

export async function setNowPlaying(t: NowPlaying | null) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  const ms = navigator.mediaSession;
  if (!t) { lastId = ""; ms.metadata = null; ms.playbackState = "none"; return; }
  lastId = t.id;
  // Set text immediately so the lock screen never shows the previous beat, then add artwork
  ms.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: "Beat Room" });
  const src = await artFor(t.cover);
  if (lastId !== t.id) return;
  const type = src.endsWith(".png") || src.startsWith("blob:") ? "image/png" : "image/jpeg";
  ms.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: "Beat Room", artwork: [{ src, sizes: "512x512", type }] });
}

export function setPlaybackState(playing: boolean) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  navigator.mediaSession.playbackState = playing ? "playing" : "paused";
}

export function setPosition(pos: number, dur: number) {
  const ms = typeof navigator !== "undefined" ? navigator.mediaSession : undefined;
  if (!ms?.setPositionState || !Number.isFinite(dur) || dur <= 0) return;
  try { ms.setPositionState({ duration: dur, position: Math.min(Math.max(0, pos), dur), playbackRate: 1 }); } catch { /* unsupported */ }
}

type Handlers = Partial<Record<MediaSessionAction, ((d: MediaSessionActionDetails) => void) | null>>;
export function setHandlers(h: Handlers) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  for (const [k, fn] of Object.entries(h)) {
    try { navigator.mediaSession.setActionHandler(k as MediaSessionAction, fn ?? null); } catch { /* action unsupported */ }
  }
}
