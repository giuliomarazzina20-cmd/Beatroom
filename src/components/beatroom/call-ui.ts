/** Secondary actions are transient; primary camera/beat/mic controls are independent. */
export const CALL_REVEAL_MS = 7000;
/** Horizontal drag distance that adds a beat to the queue. */
export const SWIPE_QUEUE_PX = 72;

/** Same full catalog and personal saved-id set as the profile; no preview limit. */
export function callLibrary<T extends { id: string }>(beats: T[], saved: ReadonlySet<string>, savedOnly: boolean): T[] {
  return savedOnly ? beats.filter((b) => saved.has(b.id)) : beats;
}

/** Lock synchronously before starting work; unrelated controls remain independent. */
export function createCallActionLock() {
  const pending = new Set<string>();
  return {
    acquire(key: string) { if (pending.has(key)) return false; pending.add(key); return true; },
    release(key: string) { pending.delete(key); },
  };
}

/** Move one item to a new index (drag & drop reorder). */
export function moveItem<T>(arr: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= arr.length) return arr;
  const out = [...arr];
  const [x] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(to, out.length)), 0, x as T);
  return out;
}

/**
 * Choose the next beat. Shuffle picks randomly (avoiding current and recent) and never touches the queue;
 * otherwise the manual queue head plays and is consumed, then the library order.
 */
export function pickNext(o: { queue: string[]; shuffle: boolean; current: string; pool: string[]; recent?: string[]; rand?: () => number }): { beat: string; queue: string[] } | null {
  if (o.shuffle) {
    const cand = [...new Set([...o.pool, ...o.queue])].filter((id) => id !== o.current);
    const fresh = cand.filter((id) => !(o.recent ?? []).includes(id));
    const list = fresh.length ? fresh : cand;
    if (!list.length) return null;
    return { beat: list[Math.floor((o.rand ?? Math.random)() * list.length)]!, queue: o.queue };
  }
  const [head, ...rest] = o.queue;
  if (head) return { beat: head, queue: rest };
  if (o.pool.length < 2 && o.pool[0] === o.current) return null;
  if (!o.pool.length) return null;
  const i = o.pool.indexOf(o.current);
  return { beat: o.pool[(i + 1) % o.pool.length]!, queue: o.queue };
}

type ExploreBeat = { id: string; genre: string; producer: string; plays?: number; saves?: number };
const genreList = (g: string) => g.split(/\s*,\s*/).filter(Boolean);
/**
 * Call Explore: personal suggestions first (my genres, genres/producers of beats I saved, then popularity),
 * then one section per app genre that actually has beats; empty genres are omitted.
 */
export function exploreSections<T extends ExploreBeat>(beats: T[], o: { genres: string[]; saved: ReadonlySet<string>; order: readonly string[]; max?: number }): { suggested: T[]; categories: { genre: string; beats: T[] }[] } {
  const savedBeats = beats.filter((b) => o.saved.has(b.id));
  const likedG = new Map<string, number>();
  for (const g of o.genres) likedG.set(g, (likedG.get(g) ?? 0) + 3);
  for (const b of savedBeats) for (const g of genreList(b.genre)) likedG.set(g, (likedG.get(g) ?? 0) + 1);
  const likedP = new Set(savedBeats.map((b) => b.producer));
  const pop = (b: T) => Math.log10(1 + (b.plays ?? 0) + 2 * (b.saves ?? 0));
  const score = (b: T) => genreList(b.genre).reduce((a, g) => a + (likedG.get(g) ?? 0), 0) * 2 + (likedP.has(b.producer) ? 2 : 0) + pop(b) - (o.saved.has(b.id) ? 1.5 : 0);
  const suggested = [...beats].map((b, i) => ({ b, s: score(b), i })).sort((x, y) => y.s - x.s || x.i - y.i).slice(0, o.max ?? 10).map((x) => x.b);
  const categories = o.order.map((genre) => ({ genre, beats: beats.filter((b) => genreList(b.genre).includes(genre)) })).filter((c) => c.beats.length > 0);
  return { suggested, categories };
}
