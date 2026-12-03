/** Rules for the optional per-freestyle cover. The profile photo stays the default; null means "no custom cover". */
export const COVER_MAX_PX = 480;
/** Same ceiling the database enforces on the stored image. */
export const COVER_MAX_CHARS = 300_000;
export const COVER_SOURCE_MAX_BYTES = 25 * 1024 * 1024;
export const COVER_ERROR = "Couldn't use that image. Try another one.";

/** A stored cover is a small resized JPEG/PNG/WebP image, never a remote address. */
export function validCover(v: unknown): v is string {
  return typeof v === "string" && v.length <= COVER_MAX_CHARS && /^data:image\/(jpeg|png|webp);base64,/.test(v);
}
/** Short message for a file that can't become a cover, or null when it can be tried. */
export function coverFileError(file: { type: string; size: number }): string | null {
  if (file.type && !file.type.startsWith("image/")) return "Choose an image file.";
  if (file.size <= 0) return COVER_ERROR;
  if (file.size > COVER_SOURCE_MAX_BYTES) return "That image is too large.";
  return null;
}
/** What the preview and the saved card show: the custom cover, else the author's profile photo. */
export function shownCover(custom: string | null | undefined, profilePhoto: string | null | undefined): string | null {
  return validCover(custom) ? custom : profilePhoto ?? null;
}
/** What a save writes: an explicit choice (image or null = default) wins; an unspecified cover keeps the stored one. */
export function resolveCover(requested: string | null | undefined, existing: string | null | undefined): string | null {
  if (requested === undefined) return existing ?? null;
  return validCover(requested) ? requested : null;
}
