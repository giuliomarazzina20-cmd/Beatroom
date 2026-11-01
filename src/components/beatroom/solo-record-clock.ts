export function musicalPosition(now: number, startAt: number, bpm: number, bars: number, countInAt: number | null = startAt - 4 * 60 / bpm, fileDuration?: number) {
  const beatSeconds = 60 / bpm;
  const duration = fileDuration ?? bars * 4 * beatSeconds;
  const elapsed = Math.max(0, Math.min(duration, now - startAt));
  const countingIn = now < startAt;
  const beatIndex = Math.max(0, Math.min(bars * 4 - 1, Math.floor(elapsed / beatSeconds)));
  const bar = Math.floor(beatIndex / 4) + 1;
  const countBeat = countInAt === null || now < countInAt ? -1 : Math.max(0, Math.min(3, Math.floor((now - countInAt) / beatSeconds)));
  return { elapsed, duration, countingIn, bar, beat: countingIn ? countBeat : beatIndex % 4, wordGroup: Math.floor((bar - 1) / 4), ended: now >= startAt + duration };
}
export function elapsedLabel(seconds: number) {
  const n = Math.floor(Math.max(0, seconds));
  return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
}