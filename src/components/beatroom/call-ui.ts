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
