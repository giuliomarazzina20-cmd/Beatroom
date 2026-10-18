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
