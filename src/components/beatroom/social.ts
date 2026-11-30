import { supabase } from "@/integrations/supabase/client";
import type { Beat } from "./data";

export type Role = "freestyler" | "producer" | "both";
export type Profile = {
  id: string; username: string; display_name: string; avatar_url: string | null;
  bio: string; city: string; role: Role; genres: string[]; instagram: string;
};
export type Follow = { follower_id: string; following_id: string };

export const ROLE_LABEL: Record<Role, string> = { freestyler: "Freestyler", producer: "Producer", both: "Freestyler + Producer" };

export type BeatRow = { id: string; producer_id: string; title: string; cover_url: string | null; bpm: number; genre: string; mood: string; description: string; hashtags: string[]; duration_secs: number; plays: number; uses: number; saves: number; created_at: string; audio_path: string | null; audio_mime_type: string | null };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
export function toBeat(r: BeatRow, profiles: Profile[]): Beat {
  const u = profiles.find((p) => p.id === r.producer_id)?.username ?? "producer";
  return { id: "db:" + r.id, title: r.title, producer: "@" + u, bpm: r.bpm, genre: r.genre, mood: r.mood, duration: mmss(r.duration_secs), cover: r.cover_url, producerId: r.producer_id, description: r.description, hashtags: r.hashtags ?? [], created: r.created_at, plays: r.plays, uses: r.uses, saves: r.saves, audioPath: r.audio_path, mime: r.audio_mime_type };
}

export async function loadSocial(): Promise<{ profiles: Profile[]; follows: Follow[]; beats: Beat[] }> {
  const [p, f, b] = await Promise.all([
    supabase.from("profiles").select("id,username,display_name,avatar_url,bio,city,role,genres,instagram").limit(1000),
    supabase.from("follows").select("follower_id,following_id").limit(5000),
    supabase.from("beats").select("id,producer_id,title,cover_url,bpm,genre,mood,description,hashtags,duration_secs,plays,uses,saves,created_at,audio_path,audio_mime_type").order("created_at", { ascending: false }).limit(500),
  ]);
  const profiles = (p.data ?? []) as Profile[];
  return { profiles, follows: (f.data ?? []) as Follow[], beats: ((b.data ?? []) as BeatRow[]).map((r) => toBeat(r, profiles)) };
}

export function countsFor(id: string, follows: Follow[]) {
  const followers = [...new Set(follows.filter((f) => f.following_id === id).map((f) => f.follower_id))];
  const following = [...new Set(follows.filter((f) => f.follower_id === id).map((f) => f.following_id))];
  const buddies = following.filter((x) => followers.includes(x));
  return { followers, following, buddies };
}

export type RelMode = "followers" | "following" | "buddies";
export type RelPage = { rows: Profile[]; total: number };
export const REL_PAGE = 30;

const PROFILE_COLS = "id,username,display_name,avatar_url,bio,city,role,genres,instagram";

async function profilesFor(rows: { profile_id: string; total: number }[]): Promise<RelPage> {
  const ids = rows.map((r) => r.profile_id);
  if (!ids.length) return { rows: [], total: 0 };
  const { data, error } = await supabase.from("profiles").select(PROFILE_COLS).in("id", ids);
  if (error) throw error;
  const byId = new Map(((data ?? []) as Profile[]).map((p) => [p.id, p]));
  return { rows: ids.map((id) => byId.get(id)).filter((p): p is Profile => !!p), total: Number(rows[0]?.total ?? 0) };
}

/** Paginated relation list with an exact server-side total (server function; raw follow rows are only visible to the people involved). */
export async function listRelations(userId: string, mode: RelMode, page: number): Promise<RelPage> {
  const { data, error } = await supabase.rpc("list_profile_relations", { _user: userId, _mode: mode, _offset: page * REL_PAGE, _limit: REL_PAGE });
  if (error) throw error;
  return profilesFor((data ?? []) as { profile_id: string; total: number }[]);
}

/** People the viewer follows who follow the profile owner ("Followed by…"); always scoped to the signed-in viewer. */
export async function mutualConnections(_viewerId: string, ownerId: string): Promise<RelPage> {
  const { data, error } = await supabase.rpc("followed_by_mutuals", { _owner: ownerId, _offset: 0, _limit: 50 });
  if (error) throw error;
  return profilesFor((data ?? []) as { profile_id: string; total: number }[]);
}

export type FollowStats = { followers: number; following: number; buddies: number };
/** Aggregate follower/following/Buddy counts for profiles, without exposing individual follow rows. */
export async function fetchFollowStats(ids: string[]): Promise<Map<string, FollowStats>> {
  if (!ids.length) return new Map();
  const { data, error } = await supabase.rpc("profile_follow_stats", { _ids: ids });
  if (error) throw error;
  return new Map((data ?? []).map((r) => [r.profile_id, { followers: r.followers, following: r.following, buddies: r.buddies }]));
}

/** Page size for a producer's published beats on their profile */
export const PRODUCER_BEATS_PAGE = 20;
const BEAT_COLS = "id,producer_id,title,cover_url,bpm,genre,mood,description,hashtags,duration_secs,plays,uses,saves,created_at,audio_path,audio_mime_type";
/** Published beats of one producer: newest publication first, id as stable tie-breaker. Inserting a row is publishing (no drafts exist). */
export async function listProducerBeats(producerId: string, page: number, profiles: Profile[]): Promise<{ rows: Beat[]; more: boolean }> {
  const from = page * PRODUCER_BEATS_PAGE;
  const { data, error } = await supabase.from("beats").select(BEAT_COLS).eq("producer_id", producerId)
    .order("created_at", { ascending: false }).order("id", { ascending: false })
    .range(from, from + PRODUCER_BEATS_PAGE);
  if (error) throw error;
  const rows = (data ?? []) as BeatRow[];
  return { rows: rows.slice(0, PRODUCER_BEATS_PAGE).map((r) => toBeat(r, profiles)), more: rows.length > PRODUCER_BEATS_PAGE };
}
/** Merge pages, dropping duplicates by id while keeping first occurrence order */
export function mergeBeatPages(pages: { rows: Beat[] }[]): Beat[] {
  const seen = new Set<string>(); const out: Beat[] = [];
  for (const p of pages) for (const b of p.rows) if (!seen.has(b.id)) { seen.add(b.id); out.push(b); }
  return out;
}
