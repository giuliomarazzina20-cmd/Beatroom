import { supabase } from "@/integrations/supabase/client";

export type Role = "freestyler" | "producer" | "both";
export type Profile = {
  id: string; username: string; display_name: string; avatar_url: string | null;
  bio: string; city: string; role: Role; genres: string[]; instagram: string;
};
export type Follow = { follower_id: string; following_id: string };

export const ROLE_LABEL: Record<Role, string> = { freestyler: "Freestyler", producer: "Producer", both: "Freestyler + Producer" };

export async function loadSocial(): Promise<{ profiles: Profile[]; follows: Follow[] }> {
  const [p, f] = await Promise.all([
    supabase.from("profiles").select("id,username,display_name,avatar_url,bio,city,role,genres,instagram").limit(1000),
    supabase.from("follows").select("follower_id,following_id").limit(5000),
  ]);
  return { profiles: (p.data ?? []) as Profile[], follows: (f.data ?? []) as Follow[] };
}

export function countsFor(id: string, follows: Follow[]) {
  const followers = follows.filter((f) => f.following_id === id).map((f) => f.follower_id);
  const following = follows.filter((f) => f.follower_id === id).map((f) => f.following_id);
  const buddies = following.filter((x) => followers.includes(x));
  return { followers, following, buddies };
}
