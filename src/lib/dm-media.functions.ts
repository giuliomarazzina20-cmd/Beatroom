import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checkMediaSize, identifyMedia, DM_MEDIA_BUCKET, DM_VOICE_MAX, DM_VOICE_SECONDS } from "./dm-media-validation";

/** Bounded cleanup on the sender's next attachment action, never on recipient playback. */
export const cleanupDmMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const cutoff = new Date(Date.now() - 86400000).toISOString();
    const { data: operations } = await context.supabase.from("dm_media_operations").select("id,path,status,created_at").eq("sender_id", context.userId).neq("status", "sent").limit(20);
    for (const operation of operations ?? []) {
      if (operation.status !== "cancelled" && operation.created_at >= cutoff) continue;
      const { data: status, error } = await context.supabase.rpc("cancel_dm_media", { _id: operation.id });
      if (error || status !== "cancelled") continue;
      // The cancellation lock excludes finalization; an additional confirmed-row check is defensive.
      const { data: message } = await context.supabase.from("dm_messages").select("id").eq("id", operation.id).maybeSingle();
      if (message) continue;
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.storage.from(DM_MEDIA_BUCKET).remove([operation.path]);
    }
    return { checked: true };
  });

/** Actor and object path come from the protected operation, never from the caller. */
export const confirmDmMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { data: op, error } = await context.supabase.from("dm_media_operations").select("*").eq("id", data.id).eq("sender_id", context.userId).single();
    if (error || !op || op.status === "cancelled") throw new Error("This send operation is no longer available.");
    const { data: participant } = await context.supabase.rpc("is_dm_participant", { _conv: op.conversation_id });
    if (!participant) throw new Error("This conversation is no longer available.");
    if (op.status === "sent") {
      const { data: row, error: e } = await context.supabase.from("dm_messages").select("*").eq("id", op.id).single();
      if (e || !row) throw new Error("Couldn't confirm this message. Retry.");
      return row;
    }
    const { data: info, error: infoError } = await context.supabase.storage.from(DM_MEDIA_BUCKET).info(op.path);
    if (infoError || !info || Number(info.size) !== op.size || info.contentType !== op.mime) throw new Error("The upload is incomplete. Retry.");
    checkMediaSize(Number(info.size));
    const { data: signed, error: signError } = await context.supabase.storage.from(DM_MEDIA_BUCKET).createSignedUrl(op.path, 120);
    if (signError || !signed) throw new Error("Couldn't validate this file. Retry.");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    let width = 0, height = 0, duration: number | null = null;
    try {
      const head = await fetch(signed.signedUrl, { headers: { Range: "bytes=0-262143" }, signal: controller.signal });
      if (!head.ok) throw new Error("Couldn't read the uploaded file.");
      const bytes = new Uint8Array(await head.arrayBuffer());
      const format = identifyMedia(bytes, op.filename, op.mime);
      if (format.kind !== op.kind || format.mime !== op.mime) throw new Error("File contents do not match this attachment.");
      if (op.kind === "photo") {
        const { imageSize } = await import("image-size");
        const dimensions = imageSize(bytes);
        width = dimensions.width; height = dimensions.height;
      } else if (op.kind === "voice") {
        const { Input, UrlSource, ALL_FORMATS } = await import("mediabunny");
        const input = new Input({ source: new UrlSource(signed.signedUrl, { fetchFn: (url, init) => fetch(url, { ...init, signal: controller.signal }), getRetryDelay: () => null }), formats: ALL_FORMATS });
        try {
          if (await input.getPrimaryVideoTrack()) throw new Error("Voice messages can't contain video.");
          const track = await input.getPrimaryAudioTrack();
          if (!track || !["opus", "aac", "vorbis"].includes(String(track.codec))) throw new Error("Unsupported voice message audio.");
          duration = await input.computeDuration();
        } finally { input.dispose(); }
        width = 1; height = 1;
        if (!duration || !Number.isFinite(duration) || duration > DM_VOICE_SECONDS + 1) throw new Error("Voice messages can be up to 5 minutes.");
        if (op.size > DM_VOICE_MAX) throw new Error("This voice message is too large.");
      } else {
        const { Input, UrlSource, ALL_FORMATS } = await import("mediabunny");
        const input = new Input({ source: new UrlSource(signed.signedUrl, { fetchFn: (url, init) => fetch(url, { ...init, signal: controller.signal }), getRetryDelay: () => null }), formats: ALL_FORMATS });
        try {
          const track = await input.getPrimaryVideoTrack();
          if (!track) throw new Error("This file has no video track.");
          width = await track.getDisplayWidth(); height = await track.getDisplayHeight();
          duration = await input.computeDuration();
          if (!["avc", "hevc", "vp8", "vp9", "av1"].includes(String(track.codec))) throw new Error("Unsupported video codec.");
        } finally { input.dispose(); }
      }
      if (!width || !height || (op.kind === "video" && (!duration || !Number.isFinite(duration)))) throw new Error("Invalid media dimensions or duration.");
    } finally { clearTimeout(timer); }
    // Only the verified operation can cross this privileged, atomic finalization boundary.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error: finalizeError } = await supabaseAdmin.rpc("finalize_dm_media", { _actor: context.userId, _id: op.id, _width: width, _height: height, _duration: duration ?? 0 });
    if (finalizeError || !rows?.[0]) throw new Error("Couldn't send this attachment. Retry reuses the uploaded file.");
    return rows[0];
  });