import type { Role } from "./social";

/** Where shared profile links point: the published app, never a preview or local address. */
export const PUBLISHED_ORIGIN = "https://beatroom.lovable.app";

const isPreviewHost = (host: string) => host === "localhost" || host === "127.0.0.1" || host.includes("preview--") || host.endsWith(".lovableproject.com");

/** Direct link to a Beatroom profile ("" when there is no username to link). */
export function profileShareUrl(username: string, origin = typeof window !== "undefined" ? window.location.origin : PUBLISHED_ORIGIN): string {
  const u = username.trim().replace(/^@/, "");
  if (!u) return "";
  let base = PUBLISHED_ORIGIN;
  try { const url = new URL(origin); if (url.protocol === "https:" && !isPreviewHost(url.hostname)) base = url.origin; } catch { /* keep published */ }
  return `${base}/u/${encodeURIComponent(u)}`;
}

/** Username carried by a shared profile path (/u/name), or null for any other path. */
export function profileFromPath(pathname: string): string | null {
  const m = pathname.match(/^\/u\/([^/]+)\/?$/);
  if (!m) return null;
  try { return decodeURIComponent(m[1]!).replace(/^@/, "").trim() || null; } catch { return null; }
}

/** Title in the profile header: the active mode for accounts with both roles, nothing otherwise. */
export function headerModeLabel(role: Role | undefined, mode: "freestyler" | "producer"): string | null {
  if (role !== "both") return null;
  return mode === "producer" ? "Producer" : "Freestyler";
}

/** Grey line under the bio: the roles enabled on the account, whatever view is active. */
export function roleLine(role: Role | undefined): string {
  return role === "both" ? "Producer / Freestyler" : role === "producer" ? "Producer" : "Freestyler";
}
