import { z } from "zod";

export const STORY_STYLES = ["Classic", "Modern", "Typewriter", "Strong", "Neon", "Editorial", "Script", "Rounded"] as const;
export const STORY_COLORS = ["light", "dark", "red", "yellow", "green", "blue", "pink"] as const;
const position = { x: z.number().finite().min(0.05).max(0.95), y: z.number().finite().min(0.05).max(0.95), size: z.number().finite().min(0.03).max(0.16), rotation: z.number().finite().min(-180).max(180) };
export const overlaySchema = z.object({ id: z.string().uuid(), text: z.string().min(1).max(500), style: z.enum(STORY_STYLES), color: z.enum(STORY_COLORS), background: z.boolean(), align: z.enum(["left", "center", "right"]), ...position }).strict();
export type StoryOverlay = z.infer<typeof overlaySchema>;
export const storyBeatSchema = z.object({ id: z.string().uuid(), producerId: z.string().uuid(), start: z.number().finite().min(0), duration: z.number().finite().gt(0).max(60), volume: z.number().finite().min(0).max(1), originalVolume: z.number().finite().min(0).max(1), artwork: z.boolean(), ...position }).strict();
export type StoryBeat = z.infer<typeof storyBeatSchema>;
export const compositionSchema = z.object({ overlays: z.array(overlaySchema).max(20), beat: storyBeatSchema.nullable() }).strict();
export type StoryComposition = z.infer<typeof compositionSchema>;
export const emptyComposition = (): StoryComposition => ({ overlays: [], beat: null });
export const PHOTO_STORY_DURATION = 17;
export const CAPTURE_HOLD_MS = 280;
export const CAPTURE_MAX_SECONDS = 17;
export function segmentBounds(start: number, mediaDuration: number, beatDuration: number) {
  const duration = Math.min(Math.max(0, mediaDuration), Math.max(0, beatDuration), CAPTURE_MAX_SECONDS);
  return { start: Math.min(Math.max(0, start), Math.max(0, beatDuration - duration)), duration };
}
export function homeCameraSwipe(dx: number, dy: number, ms: number) { return dx < -85 && Math.abs(dx) > Math.abs(dy) * 1.8 && ms < 750; }
export function captureMime(supported: (mime: string) => boolean) { return ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp8,opus", "video/webm"].find(supported) ?? null; }
export function clampPosition(n: number) { return Math.min(0.95, Math.max(0.05, n)); }