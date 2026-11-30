/** Recent beat searches: newest first, unique ignoring case and surrounding spaces, capped. */
export const RECENT_SEARCH_LIMIT = 10;

export function addRecentSearch(list: readonly string[], term: string): string[] {
  const clean = term.trim();
  if (!clean) return [...list];
  const key = clean.toLowerCase();
  return [clean, ...list.filter((t) => t.trim().toLowerCase() !== key)].slice(0, RECENT_SEARCH_LIMIT);
}

const storageKey = (uid: string) => `br_beat_searches:${uid}`;

export function loadRecentSearches(uid: string | null): string[] {
  if (!uid) return [];
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(storageKey(uid)) ?? "[]");
    return Array.isArray(raw) ? raw.filter((t): t is string => typeof t === "string" && t.trim().length > 0).slice(0, RECENT_SEARCH_LIMIT) : [];
  } catch { return []; }
}

export function storeRecentSearches(uid: string | null, list: readonly string[]): void {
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
