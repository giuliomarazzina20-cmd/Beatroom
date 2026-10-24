export function musicalPosition(now: number, startAt: number, bpm: number, bars: number) {
  const beatSeconds = 60 / bpm;
  const duration = bars * 4 * beatSeconds;
  const elapsed = Math.max(0, Math.min(duration, now - startAt));
  const countingIn = now < startAt;
  const beatIndex = Math.max(0, Math.min(bars * 4 - 1, Math.floor(elapsed / beatSeconds + 1e-8)));
  const bar = Math.floor(beatIndex / 4) + 1;
  const countBeat = Math.max(0, Math.min(3, Math.floor((now - (startAt - 4 * beatSeconds)) / beatSeconds)));
  return { elapsed, duration, countingIn, bar, beat: countingIn ? countBeat : beatIndex % 4, wordGroup: Math.floor((bar - 1) / 4), ended: now >= startAt + duration };
}