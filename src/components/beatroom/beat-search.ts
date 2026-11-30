import type { Beat } from "./data";

/** Beat hashtags and ranked, typo-tolerant beat search. */
export const TAG_LIMIT = 10;
export const TAG_MAX_LENGTH = 40;

const fold = (v: string) => v.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Matching identity of a tag: "Shiva type beat", "#ShivaTypeBeat" and "shiva-type-beat" share one key. */
export const tagKey = (v: string) => fold(v).replace(/[^\p{L}\p{N}]/gu, "");
/** Lowercase words separated by single spaces, punctuation dropped. */
const words = (v: string) => fold(v).replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Stored form of one tag, without "#": multiword input becomes ShivaTypeBeat. Empty when nothing usable. */
export function cleanTag(input: string): string {
  const parts = input.normalize("NFC").replace(/^[#\s]+/, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const tag = parts.length > 1 ? parts.map((p) => p[0]!.toUpperCase() + p.slice(1)).join("") : parts[0] ?? "";
  return tag.slice(0, TAG_MAX_LENGTH);
}

/** Adds the tags typed in `input` (separated by commas, new lines or "#"), skipping duplicates and anything past the limit. */
export function addTags(list: readonly string[], input: string): string[] {
  const out = [...list];
  const seen = new Set(out.map(tagKey));
  for (const piece of input.split(/[,\n#]+/)) {
    const tag = cleanTag(piece);
    const key = tagKey(tag);
    if (!key || seen.has(key) || out.length >= TAG_LIMIT) continue;
    seen.add(key); out.push(tag);
  }
  return out;
}

/** Edit distance counting a swap of two neighbouring letters as one mistake. */
export function typoDistance(a: string, b: string): number {
  const h = a.length, w = b.length;
  if (!h) return w;
  if (!w) return h;
  const d: number[][] = Array.from({ length: h + 1 }, (_, i) => [i, ...new Array<number>(w).fill(0)]);
  for (let j = 1; j <= w; j++) d[0]![j] = j;
  for (let i = 1; i <= h; i++) for (let j = 1; j <= w; j++) {
    const cost = a[i - 1] === b[j - 1] ? 0 : 1;
    let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
    d[i]![j] = v;
  }
  return d[h]![w]!;
}

/** Mistakes tolerated for a query of this length: none under 4 letters, then one per 4 letters, at most 3. */
const allowedTypos = (length: number) => (length < 4 ? 0 : Math.min(3, Math.floor(length / 4)));

/** Smallest typo distance between the query and the title, its start, or a run of its words; null when not credible. */
function titleTypos(query: string, title: string): number | null {
  const letters = query.replace(/ /g, "");
  const max = allowedTypos(letters.length);
  if (!max) return null;
  const tw = title.split(" ");
  const n = query.split(" ").length;
  const candidates = [title, title.slice(0, query.length)];
  for (let i = 0; i + n <= tw.length; i++) candidates.push(tw.slice(i, i + n).join(" "));
  let best = Infinity;
  for (const c of candidates) if (Math.abs(c.length - query.length) <= max) best = Math.min(best, typoDistance(query, c));
  return best <= max ? best : null;
}

export type BeatHit = { beat: Beat; tag?: string };

/**
 * Ranked search by title, producer and hashtags, ignoring capitalization:
 * exact title, exact hashtag, title containing the query, producer or partial hashtag, then titles within a few typos (closest first).
 */
export function searchBeats(beats: readonly Beat[], query: string): BeatHit[] {
  const q = words(query);
  const key = tagKey(query);
  if (!key) return [];
  const ranked: { hit: BeatHit; tier: number; typos: number; order: number }[] = [];
  beats.forEach((beat, order) => {
    const title = words(beat.title);
    const tags = beat.hashtags ?? [];
    const exactTag = tags.find((t) => tagKey(t) === key);
    const partialTag = exactTag ?? (key.length >= 2 ? tags.find((t) => tagKey(t).includes(key)) : undefined);
    const hit: BeatHit = partialTag ? { beat, tag: partialTag } : { beat };
    let tier: number, typos = 0;
    if (title === q || tagKey(beat.title) === key) tier = 0;
    else if (exactTag) tier = 1;
    else if (title.includes(q)) tier = 2;
    else if (words(beat.producer).includes(q) || partialTag) tier = 3;
    else {
      const t = titleTypos(q, title);
      if (t === null) return;
      tier = 4; typos = t;
    }
    ranked.push({ hit, tier, typos, order });
  });
  return ranked.sort((a, b) => a.tier - b.tier || a.typos - b.typos || a.order - b.order).map((r) => r.hit);
}
