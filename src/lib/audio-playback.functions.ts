import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Signs playback for published audio after checking the exact row under the caller's own access rules. */
export const signPlayback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ bucket: z.enum(["freestyle-audio", "beat-audio"]), path: z.string().min(3).max(300) }).parse(v))
  .handler(async ({ data, context }) => {
    const owner = data.path.split("/")[0];
    let allowed = owner === context.userId;
    if (!allowed && data.bucket === "freestyle-audio") {
      const { data: row } = await context.supabase.from("freestyles").select("user_id").eq("audio_path", data.path).eq("visibility", "public").limit(1).maybeSingle();
      allowed = !!row && row.user_id === owner;
    } else if (!allowed) {
      const { data: row } = await context.supabase.from("beats").select("producer_id").eq("audio_path", data.path).limit(1).maybeSingle();
      allowed = !!row && row.producer_id === owner;
    }
    if (!allowed) return { url: null as string | null };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed } = await supabaseAdmin.storage.from(data.bucket).createSignedUrl(data.path, data.bucket === "freestyle-audio" ? 60 * 5 : 60 * 30);
    if (signed?.signedUrl && data.bucket === "beat-audio") {
      const { data: beat } = await context.supabase.from("beats").select("id,producer_id").eq("audio_path", data.path).limit(1).maybeSingle();
      if (beat && beat.producer_id === owner) {
        const { error } = await supabaseAdmin.rpc("record_authorized_beat_play", { _beat: beat.id, _actor: context.userId });
        if (error) console.error("Could not record authorized playback access");
      }
    }
    return { url: signed?.signedUrl ?? null };
  });
