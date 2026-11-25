import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { identifyMedia } from "./dm-media-validation";
import { checkStoryMedia, STORY_BUCKET } from "./story-limits";
import { compositionSchema, emptyComposition, PHOTO_STORY_DURATION } from "./story-composition";

/** Owner-scoped cleanup: abandoned pending uploads (>24h), cancelled uploads, and files of expired stories. */
export const cleanupStories = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const cutoff = new Date(Date.now() - 86400000).toISOString();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ops } = await context.supabase.from("story_operations").select("id,path,status,created_at").eq("owner_id", context.userId).neq("status", "published").limit(20);
    for (const op of ops ?? []) {
      if (op.status !== "cancelled" && op.created_at >= cutoff) continue;
      // cancel_story locks the row, so a concurrent finalize either wins (published) or is blocked.
      const { data: status, error } = await context.supabase.rpc("cancel_story", { _id: op.id });
      if (error || status !== "cancelled") continue;
      await supabaseAdmin.storage.from(STORY_BUCKET).remove([op.path]);
    }
    // Expiry is enforced by can_view_story; physical removal here is best effort and only touches this owner's expired story files.
    const { data: expired } = await supabaseAdmin.from("stories").select("id").eq("owner_id", context.userId).lt("expires_at", cutoff).limit(20);
    if (expired?.length) {
      const { data: media } = await supabaseAdmin.from("story_media").select("path").in("story_id", expired.map((s) => s.id));
      const paths = (media ?? []).map((m) => m.path).filter((p) => p.startsWith(`${context.userId}/`));
      if (paths.length) await supabaseAdmin.storage.from(STORY_BUCKET).remove(paths);
    }
    return { checked: true };
  });

/** Server-side verification + atomic publication. Owner, path, audience come from the operation row only. */
export const confirmStory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.string().uuid(), composition: compositionSchema.optional() }).strict().parse(v))
  .handler(async ({ data, context }) => {
    const { data: op, error } = await context.supabase.from("story_operations").select("*").eq("id", data.id).eq("owner_id", context.userId).maybeSingle();
    if (error || !op) throw new Error("This story upload is no longer available.");
    if (op.status === "cancelled") throw new Error("This story upload was cancelled.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const composition = data.composition ?? emptyComposition();
    if (op.status !== "published") {
      const { data: info, error: infoError } = await supabaseAdmin.storage.from(STORY_BUCKET).info(op.path);
      if (infoError || !info || Number(info.size) !== op.size || info.contentType !== op.mime) throw new Error("The upload is incomplete. Retry.");
      const { data: signed, error: signError } = await supabaseAdmin.storage.from(STORY_BUCKET).createSignedUrl(op.path, 120);
      if (signError || !signed) throw new Error("Couldn't validate this file. Retry.");
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      let width = 0, height = 0, duration: number | null = null;
      try {
        const head = await fetch(signed.signedUrl, { headers: { Range: "bytes=0-262143" }, signal: controller.signal });
        if (!head.ok) throw new Error("Couldn't read the uploaded file.");
        const bytes = new Uint8Array(await head.arrayBuffer());
        const format = identifyMedia(bytes, op.filename, op.mime);
        if (format.kind !== op.kind || format.mime !== op.mime) throw new Error("File contents do not match this story.");
        if (op.kind === "photo") {
          const { imageSize } = await import("image-size");
          const d = imageSize(bytes);
          const rotated = (d.orientation ?? 1) >= 5;
          width = rotated ? d.height : d.width; height = rotated ? d.width : d.height;
        } else {
          const { Input, UrlSource, ALL_FORMATS } = await import("mediabunny");
          const input = new Input({ source: new UrlSource(signed.signedUrl, { fetchFn: (url, init) => fetch(url, { ...init, signal: controller.signal }), getRetryDelay: () => null }), formats: ALL_FORMATS });
          try {
            const track = await input.getPrimaryVideoTrack();
            if (!track) throw new Error("This file has no video track.");
            if (!["avc", "hevc", "vp8", "vp9", "av1"].includes(String(track.codec))) throw new Error("Unsupported video codec.");
            width = await track.getDisplayWidth(); height = await track.getDisplayHeight();
            duration = await input.computeDuration();
          } finally { input.dispose(); }
        }
        checkStoryMedia(op.kind, op.size, duration);
        if (!width || !height) throw new Error("Invalid media dimensions.");
      } finally { clearTimeout(timer); }
      if (composition.beat) {
        const b = composition.beat;
        const { data: beat } = await context.supabase.from("beats").select("id,producer_id,audio_path,duration_secs").eq("id", b.id).maybeSingle();
        if (!beat?.audio_path || beat.producer_id !== b.producerId || beat.audio_path.split("/")[0] !== beat.producer_id) throw new Error("This beat is no longer available. Remove it or choose another.");
        const { data: signedBeat } = await supabaseAdmin.storage.from("beat-audio").createSignedUrl(beat.audio_path, 60);
        if (!signedBeat) throw new Error("Couldn't validate the selected beat. Retry.");
        const { Input, UrlSource, ALL_FORMATS } = await import("mediabunny");
        const input = new Input({ source: new UrlSource(signedBeat.signedUrl, { getRetryDelay: () => null }), formats: ALL_FORMATS });
        let beatDuration: number;
        try { beatDuration = await input.computeDuration(); } finally { input.dispose(); }
        const mediaDuration = duration ?? PHOTO_STORY_DURATION;
        if (!Number.isFinite(beatDuration) || b.start + b.duration > beatDuration + .1 || Math.abs(b.duration - Math.min(mediaDuration, beatDuration)) > .2) throw new Error("The beat segment no longer matches this story. Select it again.");
      }
      const { data: rows, error: finalizeError } = await supabaseAdmin.rpc("finalize_composed_story", { _actor: context.userId, _id: op.id, _width: width, _height: height, _duration: duration ?? 0, _composition: composition });
      if (finalizeError || !rows?.[0]) throw new Error("Couldn't publish. Retry reuses the uploaded file.");
      return rows[0];
    }
    // Already published (lost response / retry): return the authoritative row and timestamps, even if expired.
    const { data: rows, error: e } = await supabaseAdmin.rpc("finalize_story", { _actor: context.userId, _id: op.id, _width: 1, _height: 1, _duration: 0 });
    if (e || !rows?.[0]) throw new Error("Couldn't confirm this story. Retry.");
    return rows[0];
  });
