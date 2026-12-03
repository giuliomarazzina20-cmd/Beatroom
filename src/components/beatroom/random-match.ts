/** Rules of Random matchmaking: only real accounts that are searching right now can be paired. */
export type Searcher = { k: string; at: number };
/**
 * Searchers sorted by join time are paired in order, so every device computes the same pairs.
 * Returns the caller's partner, or null while nobody else is searching (the search simply continues).
 */
export function randomPartner<T extends Searcher>(searchers: T[], me: string): { mine: T; other: T } | null {
  const q = [...new Map(searchers.map((x) => [x.k, x])).values()].sort((x, y) => x.at - y.at || x.k.localeCompare(y.k));
  const i = q.findIndex((x) => x.k === me);
  if (i < 0) return null;
  const other = q[i % 2 === 0 ? i + 1 : i - 1];
  const mine = q[i];
  return mine && other && other.k !== me ? { mine, other } : null;
}
/** Both matched devices derive the same room from the pair. */
export const randomRoom = (a: Searcher, b: Searcher) => `rnd-${[a.k, b.k].sort().join("-")}-${Math.min(a.at, b.at)}`;
/** Connection outcomes that mean the search is not running (as opposed to still waiting for someone). */
export const searchFailed = (status: string) => status === "CHANNEL_ERROR" || status === "TIMED_OUT";
