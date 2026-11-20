import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

/** Future viewers POST the exact story/variant with a bearer. Never issue reusable media URLs. */
export const Route = createFileRoute("/api/public/story-media")({
  server: { handlers: { POST: async ({ request }) => {
    const headers = { "Cache-Control": "private, no-store, max-age=0", "Pragma": "no-cache", "Vary": "Authorization", "X-Content-Type-Options": "nosniff" };
    const denied = () => new Response("Story unavailable", { status: 404, headers });
    const auth = request.headers.get("authorization");
    if (!auth?.startsWith("Bearer ")) return new Response("Sign in again", { status: 401, headers });
    const parsed = z.object({ storyId: z.string().uuid(), variant: z.enum(["original", "thumbnail", "converted"]) }).strict().safeParse(await request.json().catch(() => null));
    if (!parsed.success) return new Response("Bad request", { status: 400, headers });
    const url = process.env['SUPABASE_URL'];
    const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
    if (!url || !key) return new Response("Unavailable", { status: 503, headers });
    const userClient = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: auth }, fetch: (input, init) => {
        const h = new Headers(init?.headers); h.set("apikey", key);
        if (h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        return fetch(input, { ...init, headers: h });
      } },
    });
    const { data: identity, error: authError } = await userClient.auth.getUser(auth.slice(7));
    if (authError || !identity.user) return new Response("Sign in again", { status: 401, headers });
    const authorized = async () => userClient.from("story_media").select("path")
      .eq("story_id", parsed.data.storyId).eq("variant", parsed.data.variant).eq("ready", true).maybeSingle();
    const { data: media, error } = await authorized();
    if (error || !media) return denied();
    // Admin is used only for the exact file whose story was just authorized through user RLS.
    // Storage has no browser read/sign policies: a guessed path or Storage signing call cannot bypass this route.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: file, error: downloadError } = await supabaseAdmin.storage.from("story-media").download(media.path);
    if (downloadError || !file) return denied();
    // Membership/removal/expiry may change while the file is fetched; recheck before releasing bytes.
    const latest = await authorized();
    if (latest.error || latest.data?.path !== media.path) return denied();
    return new Response(file, { headers: { ...headers, "Content-Type": file.type || "application/octet-stream", "Content-Disposition": "attachment", "Content-Length": String(file.size) } });
  } } },
});