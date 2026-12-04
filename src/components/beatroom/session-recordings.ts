import type { RecResult } from "./recorder";
import type { WordCue } from "./word-prompt";

export type RecordingDraft = {
  id: string; number: number; name: string; beat: string; participants: string[];
  status: "recording" | "processing" | "ready" | "error" | "uploading" | "saved";
  result?: RecResult; error?: string | undefined; path?: string;
  /** Custom cover for this recording; null/absent = profile photo default. */
  cover?: string | null;
  /** Start second of the Home Freels loop for a video recording; null/absent = cover image. */
  previewStart?: number | null;
  /** Optional caption written before posting. */
  caption?: string;
  /** Words shown during this recording, timed from its start. */
  words?: WordCue[];
};

/** Per-call external state survives unmount while MediaRecorder finishes its last chunk. */
export class SessionRecordings {
  private drafts: RecordingDraft[] = [];
  private listeners = new Set<() => void>();
  private work = new Map<string, Promise<RecResult | null>>();
  private disposed = false;
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  snapshot = () => this.drafts;
  update(id: string, changes: Partial<RecordingDraft>) {
    if (this.disposed) return;
    this.drafts = this.drafts.map((d) => d.id === id ? { ...d, ...changes } : d);
    this.listeners.forEach((fn) => fn());
  }
  create(beat: string, participants: string[]) {
    const number = this.drafts.length + 1;
    const draft: RecordingDraft = { id: crypto.randomUUID(), number, name: `Recording ${number}`, beat, participants: [...participants], status: "recording" };
    if (!this.disposed) { this.drafts = [...this.drafts, draft]; this.listeners.forEach((fn) => fn()); }
    return draft;
  }
  finalize(id: string, result: Promise<RecResult | null>) {
    if (this.work.has(id)) return this.work.get(id);
    this.update(id, { status: "processing" });
    const work = result.then((r) => {
      this.update(id, r ? { status: "ready", result: r } : { status: "error", error: "No audio was generated for this recording." });
      return r;
    }).catch(() => {
      this.update(id, { status: "error", error: "This recording couldn't finish. No playable file is available." });
      return null;
    });
    this.work.set(id, work);
    return work;
  }
  async ready(id: string) {
    await this.work.get(id);
    const draft = this.drafts.find((d) => d.id === id);
    if (!draft?.result) throw new Error(draft?.error ?? "Recording is still being prepared.");
    return draft.result;
  }
  dispose() { this.disposed = true; this.drafts = []; this.work.clear(); this.listeners.clear(); }
}

export const eligibleBeats = (seconds: Record<string, number>) => Object.keys(seconds).filter((id) => (seconds[id] ?? 0) > 60);
export const otherFreestylers = (names: string[], me: string, bot?: string) => [...new Set(names)].filter((n) => n.replace(/^@/, "") !== me.replace(/^@/, "") && n !== bot);

export function replaceSessionRating<T extends { sessionId: string }>(rows: T[], next: T, sameRecipient: (a: T, b: T) => boolean) {
  return [...rows.filter((row) => row.sessionId !== next.sessionId || !sameRecipient(row, next)), next];
}

/** Count elapsed real playback, never the amount jumped by a seek. */
export function playbackDelta(wall: number, position: number, active: boolean) {
  if (!active || wall <= 0 || position <= 0 || Math.abs(position - wall) > 0.35) return 0;
  return Math.min(wall, position);
}

export async function saveSelectedDrafts(drafts: RecordingDraft[], selected: Set<string>, save: (draft: RecordingDraft) => Promise<void>) {
  const chosen = drafts.filter((d) => selected.has(d.id));
  if (!chosen.length) throw new Error("Select at least one recording.");
  for (const draft of chosen) if (draft.status !== "saved") await save(draft);
}