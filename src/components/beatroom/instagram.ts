/** Turn "@name", "name" or any instagram.com URL into a bare username ("" if invalid). */
export function normalizeInstagram(raw: string): string {
  let v = (raw ?? "").trim();
  const m = v.match(/instagram\.com\/([^/?#]+)/i);
  if (m) v = m[1]!;
  v = v.replace(/^@+/, "").trim().toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(v) ? v : "";
}

export const instagramWebUrl = (u: string) => `https://www.instagram.com/${u}/`;

/** Best link for a user tap, no timers:
 * Android → intent URL (opens the app on the profile, browser fallback built in);
 * iOS / desktop → https profile URL (iOS Universal Links open the app when installed). */
export function instagramHref(u: string, ua = typeof navigator !== "undefined" ? navigator.userAgent : ""): string {
  if (/Android/i.test(ua)) {
    return `intent://instagram.com/_u/${u}/#Intent;package=com.instagram.android;scheme=https;S.browser_fallback_url=${encodeURIComponent(instagramWebUrl(u))};end`;
  }
  return instagramWebUrl(u);
}
