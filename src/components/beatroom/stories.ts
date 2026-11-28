import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { PHOTO_STORY_DURATION } from "@/lib/story-composition";

export const STORY_PHOTO_SECONDS = PHOTO_STORY_DURATION;
export const STORY_RECHECK_MS = 10000;
const storySchema = z.object({ id: z.string(), owner_id: z.string(), published_at: z.string(), expires_at: z.string(), kind: z.enum(["photo", "video"]), mime: z.string(), seen: z.boolean(), liked: z.boolean().optional().default(false) });
const pageSchema = z.object({ server_now: z.string(), total: z.number(), unseen: z.number(), items: z.array(storySchema) });
export type Story = z.infer<typeof storySchema>;
export const storyKey = (uid: string | null, owner: string) => ["stories", uid, owner] as const;
export async function storyPage(owner: string, after?: Story) {
  const { data, error } = await supabase.rpc("list_active_stories", { _owner: owner, ...(after ? { _after: after.published_at, _after_id: after.id } : {}) });
  if (error) throw new Error("Couldn't load stories. Retry.");
  return pageSchema.parse(data);
}
export function firstStory(items: Story[], direct?: string) {
  if (direct) return items.find(s => s.id === direct)?.id ?? null;
  return (items.find(s => !s.seen) ?? items[0])?.id ?? null;
}
export function nextStory(items: Story[], id: string, direction: 1 | -1) {
  const index = items.findIndex(s => s.id === id);
  return index < 0 ? null : items[index + direction]?.id ?? null;
}
/** Monotonic deadline: local wall-clock errors never extend server-authorized lifetime. */
export function storyRemaining(expires: string, serverNow: string) {
  return Math.max(0, Date.parse(expires) - Date.parse(serverNow));
}
export async function checkStory(id: string) {
  const { data, error } = await supabase.rpc("story_status", { _id: id });
  if (error) throw new Error("Couldn't verify access. Retry.");
  return z.object({ server_now: z.string(), story: z.object({ id: z.string(), expires_at: z.string(), published_at: z.string() }).nullable() }).parse(data);
}
export async function loadStoryFile(id: string, signal: AbortSignal) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Your session expired. Sign in again.");
  const response = await fetch("/api/public/story-media", { method: "POST", headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ storyId: id, variant: "original" }), cache: "no-store", signal });
  if (!response.ok) throw new Error(response.status === 404 ? "Story unavailable" : response.status === 401 ? "Your session expired. Sign in again." : "Couldn't load media. Retry.");
  return response.blob();
}
export async function recordStoryView(id: string) {
  const { error } = await supabase.rpc("record_story_view", { _id: id });
  if (error) throw new Error("Couldn't save your viewed state. Retry.");
}
export async function deleteStory(id: string) {
  const { error } = await supabase.rpc("delete_story", { _id: id });
  if (error) throw new Error("Couldn't confirm deletion. Retry; your story won't be restored.");
}
const viewersSchema = z.object({ total: z.number(), items: z.array(z.object({ viewer_id: z.string(), username: z.string(), display_name: z.string(), avatar_url: z.string().nullable(), viewed_at: z.string() })) });
export async function storyViewers(id: string, offset: number) {
  const { data, error } = await supabase.rpc("story_viewers", { _id: id, _offset: offset });
  if (error) throw new Error("Couldn't load viewers. Retry.");
  return viewersSchema.parse(data);
}
const traySchema = z.array(z.object({ owner_id: z.string(), username: z.string(), display_name: z.string(), avatar_url: z.string().nullable(), total: z.number(), unseen: z.number(), latest: z.string() }));
export type TrayOwner = z.infer<typeof traySchema>[number];
export const trayKey = (uid: string | null) => ["story-tray", uid] as const;
export async function storyTray() {
  const { data, error } = await supabase.rpc("story_tray");
  if (error) throw new Error("Couldn't load stories. Retry.");
  return traySchema.parse(data ?? []);
}
export async function setStoryLike(id: string, liked: boolean) {
  const { error } = await supabase.rpc("set_story_like", { _id: id, _liked: liked });
  if (error) throw new Error(error.code === "P0002" ? "Story unavailable" : "Couldn't save your like. Retry.");
}
/** Reply (to owner) or share (to a Buddy) through the DM pipeline; the caller keeps one id per logical send. */
export async function sendStoryDm(to: string, id: string, story: string, kind: "story" | "story_reply", body = "") {
  const { error } = await supabase.rpc("story_dm", { _to: to, _id: id, _story: story, _kind: kind, _body: body });
  if (error) throw new Error(error.code === "P0002" ? "This story is no longer available to send." : error.code === "42501" ? "You can only share with your Buddies." : "Couldn't send. Retry.");
}
/** Tap vs swipe vs hold classification for the viewer surface. */
export function classifyGesture(dx: number, dy: number, ms: number) {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (dy > 110 && ay > ax) return "close" as const;
  if (ax > 60 && ax > ay) return dx < 0 ? "next-user" as const : "prev-user" as const;
  if (ax < 10 && ay < 10 && ms < 250) return "tap" as const;
  return "none" as const;
}
