/** Story-specific limits, also enforced by prepare_story/finalize_story in the database. */
export const STORY_BUCKET = "story-media";
export const STORY_PHOTO_MAX = 20 * 1024 * 1024;
export const STORY_VIDEO_MAX = 100 * 1024 * 1024;
export const STORY_VIDEO_SECONDS = 17;
export type StoryAudience = "everyone" | "close_friends";

export function checkStoryMedia(kind: string, size: number, duration: number | null) {
  if (!Number.isInteger(size) || size <= 0) throw new Error("This file is empty.");
  if (kind !== "photo" && kind !== "video") throw new Error("Choose a photo or a video.");
  if (kind === "photo" && size > STORY_PHOTO_MAX) throw new Error("Photos can be up to 20 MB.");
  if (kind === "video" && size > STORY_VIDEO_MAX) throw new Error("Videos can be up to 100 MB.");
  if (kind === "video" && (duration === null || !Number.isFinite(duration) || duration <= 0)) throw new Error("Couldn't read video duration.");
  if (kind === "video" && duration! > STORY_VIDEO_SECONDS + 0.5) throw new Error("Story videos can be up to 17 seconds. Trim it first, then choose it again.");
}
