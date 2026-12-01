/** Next beat for a genre shuffle: a random beat of that genre not yet heard in this round;
 *  once every beat has been heard the round restarts, never repeating the current beat when another exists. */
export function nextShuffled(pool: readonly string[], heard: ReadonlySet<string>, current: string | null, random: () => number = Math.random): { id: string | null; restarted: boolean } {
  const others = pool.filter((id) => id !== current);
  if (!others.length) return { id: pool[0] ?? null, restarted: true };
  const fresh = others.filter((id) => !heard.has(id));
  const from = fresh.length ? fresh : others;
  return { id: from[Math.min(from.length - 1, Math.floor(random() * from.length))] ?? null, restarted: !fresh.length };
}
