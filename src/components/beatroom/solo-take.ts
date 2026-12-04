import type { SoloCaptureResult, SoloTimeline } from "./solo-audio";
import type { SoloEdit } from "./solo-export";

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
  /** Local session metadata; never used as an identifier or storage path. */
  name?: string;
  selected?: boolean;
  /** Custom cover chosen for this take; null/absent = profile photo default. */
  cover?: string | null;
  /** Optional caption written in Review before posting. */
  caption?: string;
  /** Start second (inside the saved, trimmed video) of the Home Freels loop; null/absent = cover image. */
  previewStart?: number | null;
  status: "ready" | "failed";
  error: string | null;
  audio: { blob: Blob; mime: string; fileDuration: number | null; decodable: boolean } | null;
  /** Orientation frozen at capture start; absent on legacy takes means native orientation. */
  video?: { blob: Blob; mime: string; mirrored?: boolean } | null;
  beat: { id: string; title: string; audioPath: string | null; producer?: string; duration?: string; genre?: string; mood?: string };
  bpm: number; bars: number; words: string[];
  /** Real musical time played (stops early when Stop is pressed); not derived from bars. */
  musicalDuration: number;
  timing: SoloTakeTiming;
  gains: { mic: number; voiceMonitor: number; beatMonitor: number };
  /** Recorded with headphones: separate voice/beat mixing makes sense. Without, the mic already captured the beat. */
  headphones: boolean;
  /** Non-destructive Review edits belong to this take, not the next Ready preference. */
  edit?: SoloEdit;
  /** Peak per beat; null = not recorded (distinct from captured silence). Original values, never shifted. */
  voicePeaks: (number | null)[] | null;
  beatPeaks: number[] | null;
  /** Completed library save for this take; null while it lives only in the session. */
  saved?: { path: string; visibility: "public" | "private"; key?: string; title?: string; cover?: string | null; previewStart?: number | null; caption?: string } | null;
  /** Real per-take outcome of a Save/Save all run; null while never attempted. */
  saveState?: "pending" | "saving" | "saved" | "failed" | null;
  /** User-facing save failure message; technical detail stays in the console log. */
  saveError?: string | null;
};

/**
 * Appends a finalized take, or replaces the retake target in place. A failed retake never
 * displaces the previous take: the old recording stays until its replacement is ready.
 */
export function insertTake(list: SoloTake[], take: SoloTake, replaceId?: string | null): SoloTake[] {
  if (list.some((t) => t.id === take.id)) return list;
  const number = Math.max(0, ...list.map((t) => Number(t.name?.match(/ · (\d+)$/)?.[1]) || 0), list.length) + 1;
  const prepared = { ...take, name: take.name ?? `${take.beat.title} freestyle · ${number}`, selected: take.selected ?? validSoloTake(take) };
  if (replaceId) {
    const i = list.findIndex((x) => x.id === replaceId);
    if (i >= 0) {
      if (take.status !== "ready") return list;
      const old = list[i];
      const next = [...list]; next[i] = { ...prepared, name: old?.name ?? prepared.name, selected: old?.selected ?? prepared.selected }; return next;
    }
  }
  return [...list, prepared];
}

/** freestyles.title is unrestricted text; enforce non-empty without arbitrary character caps. */
export function freestyleNameError(name: string) { return name.trim() ? null : "Enter a freestyle name."; }
export function validSoloTake(take: SoloTake) { return take.status === "ready" && !!take.audio?.decodable && !!take.audio.blob.size && take.musicalDuration > 0; }
export function selectedSoloTakes(takes: SoloTake[]) {
  return takes.filter((t) => t.selected && validSoloTake(t)).map((t) => ({ id: t.id, name: (t.name ?? "").trim(), edit: t.edit ? { ...t.edit } : undefined, take: t, error: freestyleNameError(t.name ?? "") }));
}

export function musicalDurationAt(session: Pick<SoloTimeline, "startAt" | "duration">, at: number) {
  return Math.max(0, Math.min(session.duration, at - session.startAt));
}

export function buildSoloTake(input: {
  session: SoloTimeline; capture: Partial<SoloCaptureResult> | null; error: string | null;
  beat: SoloTake["beat"]; words: string[]; gains: SoloTake["gains"]; id?: string; voicePeaks?: (number | null)[] | null; headphones?: boolean;
}): SoloTake {
  const { session, capture, error } = input;
  const started = capture?.captureStartedAt ?? null;
  const stoppedAt = capture?.stoppedAt ?? session.startAt;
  const duration = musicalDurationAt(session, stoppedAt);
  const ok = !error && !!capture?.blob?.size && duration > 0;
  return {
    id: input.id ?? (globalThis.crypto?.randomUUID?.() ?? `take-${Date.now()}`),
    status: ok ? "ready" : "failed",
    error: ok ? null : error ?? (duration === 0 ? "Recording stopped before the beat started. Record another take." : "No audio was captured."),
    audio: capture?.blob?.size ? { blob: capture.blob, mime: capture.mime ?? capture.blob.type, fileDuration: capture.fileDuration || null, decodable: ok } : null,
    video: capture?.video ?? null, beat: { ...input.beat }, bpm: session.bpm, bars: session.bars, words: [...input.words],
    musicalDuration: duration,
    timing: {
      beatStartAt: session.startAt, countInAt: session.countInAt,
      captureStartedAt: started === null ? { value: null, kind: "unknown", method: "recorder start event not received" } : { value: started, kind: "estimated", method: "AudioContext time at MediaRecorder start event" },
      preroll: started === null ? { value: null, kind: "unknown", method: "capture start unknown" } : { value: session.startAt - started, kind: "estimated", method: "beatStartAt minus estimated capture start" },
      alignmentOffsetMs: { value: null, kind: "unknown", method: "not measured; input latency unavailable" },
      calibrationMs: session.calibrationMs, calibrationApplied: false, stoppedAt,
    },
    gains: { ...input.gains }, headphones: input.headphones ?? true, voicePeaks: input.voicePeaks ? [...input.voicePeaks] : null, beatPeaks: session.peaks.length ? [...session.peaks] : null,
  };
}

/**
 * Review timeline: t = 0 is the first beat sample. Sign convention: preroll > 0 means the
 * voice file starts BEFORE the beat, so voice file position = t + preroll. Applied exactly once here.
 * Unknown capture start falls back to "file ends at stoppedAt" (estimated, never presented as measured).
 */
export function reviewPreroll(take: Pick<SoloTake, "timing" | "audio">): { value: number; kind: "estimated" | "fallback" } {
  const p = take.timing.preroll;
  if (p.kind !== "unknown" && Number.isFinite(p.value)) return { value: p.value, kind: "estimated" };
  const file = take.audio?.fileDuration ?? 0;
  return { value: file - (take.timing.stoppedAt - take.timing.beatStartAt), kind: "fallback" };
}
export function reviewSchedule(input: { from: number; length: number; preroll: number; beatLength: number }) {
  const from = Math.max(0, Math.min(input.length, input.from));
  const voicePos = from + input.preroll;
  return {
    from, remaining: Math.max(0, input.length - from),
    /** Seconds to wait before the voice starts (voice file begins after this point of the timeline). */
    voiceDelay: voicePos < 0 ? -voicePos : 0,
    voiceOffset: Math.max(0, voicePos),
    beatOffset: input.beatLength > 0 ? from % input.beatLength : 0,
  };
}
