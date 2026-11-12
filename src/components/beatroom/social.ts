import { supabase } from "@/integrations/supabase/client";
import type { Beat } from "./data";

export type Role = "freestyler" | "producer" | "both";
export type Profile = {
  id: string; username: string; display_name: string; avatar_url: string | null;
  bio: string; city: string; role: Role; genres: string[]; instagram: string;
};
export type Follow = { follower_id: string; following_id: string };

export const ROLE_LABEL: Record<Role, string> = { freestyler: "Freestyler", producer: "Producer", both: "Freestyler + Producer" };

export type BeatRow = { id: string; producer_id: string; title: string; cover_url: string | null; bpm: number; genre: string; mood: string; description: string; duration_secs: number; plays: number; uses: number; saves: number; created_at: string; audio_path: string | null; audio_mime_type: string | null };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
export function toBeat(r: BeatRow, profiles: Profile[]): Beat {
  const u = profiles.find((p) => p.id === r.producer_id)?.username ?? "producer";
  return { id: "db:" + r.id, title: r.title, producer: "@" + u, bpm: r.bpm, genre: r.genre, mood: r.mood, duration: mmss(r.duration_secs), cover: r.cover_url, producerId: r.producer_id, description: r.description, created: r.created_at, plays: r.plays, uses: r.uses, saves: r.saves, audioPath: r.audio_path, mime: r.audio_mime_type };
}

export async function loadSocial(): Promise<{ profiles: Profile[]; follows: Follow[]; beats: Beat[] }> {
  const [p, f, b] = await Promise.all([
    supabase.from("profiles").select("id,username,display_name,avatar_url,bio,city,role,genres,instagram").limit(1000),
    supabase.from("follows").select("follower_id,following_id").limit(5000),
    supabase.from("beats").select("id,producer_id,title,cover_url,bpm,genre,mood,description,duration_secs,plays,uses,saves,created_at,audio_path,audio_mime_type").order("created_at", { ascending: false }).limit(500),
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

/** Paginated relation list with an exact server-side total. Stable order: newest first, id as tiebreaker. */
export async function listRelations(userId: string, mode: RelMode, page: number): Promise<RelPage> {
  const from = page * REL_PAGE, to = from + REL_PAGE - 1;
  if (mode === "buddies") {
    // Mutual follows: people the user follows who also follow back.
    const { data: mine, error: e1 } = await supabase.from("follows").select("following_id").eq("follower_id", userId);
    if (e1) throw e1;
    const ids = (mine ?? []).map((r) => (r as { following_id: string }).following_id);
    if (!ids.length) return { rows: [], total: 0 };
    const { data, error, count } = await supabase
      .from("follows")
      .select(`follower_id, profiles!follows_follower_id_fkey(${PROFILE_COLS})`, { count: "exact" })
      .eq("following_id", userId)
      .in("follower_id", ids)
      .order("created_at", { ascending: false })
      .range(from, to);
    if (error) throw error;
    return { rows: ((data ?? []) as unknown as { profiles: Profile }[]).map((r) => r.profiles).filter(Boolean), total: count ?? 0 };
  }
  const col = mode === "followers" ? "follower_id" : "following_id";
  const eq = mode === "followers" ? "following_id" : "follower_id";
  const fk = mode === "followers" ? "follows_follower_id_fkey" : "follows_following_id_fkey";
  const { data, error, count } = await supabase
    .from("follows")
    .select(`${col}, profiles!${fk}(${PROFILE_COLS})`, { count: "exact" })
    .eq(eq, userId)
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw error;
  return { rows: ((data ?? []) as unknown as { profiles: Profile }[]).map((r) => r.profiles).filter(Boolean), total: count ?? 0 };
}

/** People the viewer follows who follow the profile owner ("Followed by…"). */
export async function mutualConnections(viewerId: string, ownerId: string): Promise<RelPage> {
  const { data: mine, error: e1 } = await supabase.from("follows").select("following_id").eq("follower_id", viewerId);
  if (e1) throw e1;
  const ids = (mine ?? []).map((r) => (r as { following_id: string }).following_id).filter((id) => id !== ownerId);
  if (!ids.length) return { rows: [], total: 0 };
  const { data, error, count } = await supabase
    .from("follows")
    .select(`follower_id, profiles!follows_follower_id_fkey(${PROFILE_COLS})`, { count: "exact" })
    .eq("following_id", ownerId)
    .in("follower_id", ids)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return { rows: ((data ?? []) as unknown as { profiles: Profile }[]).map((r) => r.profiles).filter(Boolean), total: count ?? 0 };
}

/** Page size for a producer's published beats on their profile */
export const PRODUCER_BEATS_PAGE = 20;
const BEAT_COLS = "id,producer_id,title,cover_url,bpm,genre,mood,description,duration_secs,plays,uses,saves,created_at,audio_path,audio_mime_type";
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
