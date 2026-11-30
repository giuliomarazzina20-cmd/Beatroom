/** Recently selected beats: beat IDs, newest first, unique, capped. */
export const RECENT_BEAT_LIMIT = 25;

export function addRecentBeat(list: readonly string[], id: string): string[] {
  if (!id) return [...list];
  return [id, ...list.filter((x) => x !== id)].slice(0, RECENT_BEAT_LIMIT);
}

const storageKey = (uid: string) => `br_recent_beats:${uid}`;

export function loadRecentBeats(uid: string | null): string[] {
  if (!uid) return [];
  try {
    localStorage.removeItem(`br_beat_searches:${uid}`); // earlier text-query history
    const raw: unknown = JSON.parse(localStorage.getItem(storageKey(uid)) ?? "[]");
    return Array.isArray(raw) ? [...new Set(raw.filter((t): t is string => typeof t === "string" && t.length > 0))].slice(0, RECENT_BEAT_LIMIT) : [];
  } catch { return []; }
}

export function storeRecentBeats(uid: string | null, list: readonly string[]): void {
  if (!uid) return;
  try { localStorage.setItem(storageKey(uid), JSON.stringify(list)); } catch { /* storage full or blocked */ }
}

/** Every genre present in the catalog once, known genres first in their usual order. */
export function catalogGenres(beatGenres: readonly string[], order: readonly string[]): string[] {
  const found = new Set<string>();
  for (const g of beatGenres) for (const part of g.split(/\s*,\s*/)) if (part) found.add(part);
  const known = order.filter((g) => found.has(g));
  const extra = [...found].filter((g) => !order.includes(g)).sort((a, b) => a.localeCompare(b));
  return [...known, ...extra];
}
