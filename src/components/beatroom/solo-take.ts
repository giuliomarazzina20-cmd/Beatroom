import type { SoloCaptureResult, SoloTimeline } from "./solo-audio";

type Known<T> = { value: T; kind: "measured" | "estimated"; method: string } | { value: null; kind: "unknown"; method: string };
export type SoloTakeTiming = {
  /** AudioContext time of the scheduled beat start. */
  beatStartAt: number;
  countInAt: number | null;
  captureStartedAt: Known<number>;
  /** Seconds of voice captured before beatStartAt (positive = file starts before the beat). */
  preroll: Known<number>;
  /** Device input latency offset; positive = voice in file is late vs beat. Not measured yet. */
  alignmentOffsetMs: Known<number>;
  /** Manual tap preference from Ready, stored only — not applied to the file. */
  calibrationMs: number | null;
  calibrationApplied: false;
  stoppedAt: number;
};
export type SoloTake = {
  id: string;
  status: "ready" | "failed";
  error: string | null;
  audio: { blob: Blob; mime: string; fileDuration: number | null; decodable: boolean } | null;
  beat: { id: string; title: string; audioPath: string | null };
  bpm: number; bars: number; words: string[];
  /** Real musical time played (stops early when Stop is pressed); not derived from bars. */
  musicalDuration: number;
  timing: SoloTakeTiming;
  gains: { mic: number; voiceMonitor: number; beatMonitor: number };
  voicePeaks: null;
  beatPeaks: number[] | null;
};

export function musicalDurationAt(session: Pick<SoloTimeline, "startAt" | "duration">, at: number) {
  return Math.max(0, Math.min(session.duration, at - session.startAt));
}

export function buildSoloTake(input: {
  session: SoloTimeline; capture: Partial<SoloCaptureResult> | null; error: string | null;
  beat: SoloTake["beat"]; words: string[]; gains: SoloTake["gains"]; id?: string;
}): SoloTake {
  const { session, capture, error } = input;
  const started = capture?.captureStartedAt ?? null;
  const stoppedAt = capture?.stoppedAt ?? session.startAt;
  const ok = !error && !!capture?.blob?.size;
  return {
    id: input.id ?? (globalThis.crypto?.randomUUID?.() ?? `take-${Date.now()}`),
    status: ok ? "ready" : "failed",
    error: ok ? null : error ?? "No audio was captured.",
    audio: capture?.blob?.size ? { blob: capture.blob, mime: capture.mime ?? capture.blob.type, fileDuration: capture.fileDuration || null, decodable: ok } : null,
    beat: input.beat, bpm: session.bpm, bars: session.bars, words: input.words,
    musicalDuration: musicalDurationAt(session, stoppedAt),
    timing: {
      beatStartAt: session.startAt, countInAt: session.countInAt,
      captureStartedAt: started === null ? { value: null, kind: "unknown", method: "recorder start event not received" } : { value: started, kind: "estimated", method: "AudioContext time at MediaRecorder start event" },
      preroll: started === null ? { value: null, kind: "unknown", method: "capture start unknown" } : { value: session.startAt - started, kind: "estimated", method: "beatStartAt minus estimated capture start" },
      alignmentOffsetMs: { value: null, kind: "unknown", method: "not measured; input latency unavailable" },
      calibrationMs: session.calibrationMs, calibrationApplied: false, stoppedAt,
    },
    gains: input.gains, voicePeaks: null, beatPeaks: session.peaks.length ? session.peaks : null,
  };
}
