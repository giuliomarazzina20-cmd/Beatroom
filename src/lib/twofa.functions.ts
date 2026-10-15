import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

function serverClient() {
  const url = process.env["SUPABASE_URL"]!;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

/** Step 1 of 2FA: check the password without creating a browser session, then email a one-time code. */
export const startTwoFactor = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().email().max(255), password: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data }) => {
    const sb = serverClient();
    const { error } = await sb.auth.signInWithPassword({ email: data.email, password: data.password });
    if (error) {
      if (/confirm/i.test(error.message)) return { ok: false as const, error: "Confirm your email first, then sign in." };
      return { ok: false as const, error: "Wrong email or password" };
    }
    await sb.auth.signOut().catch(() => {});
    const r = await sb.auth.signInWithOtp({ email: data.email, options: { shouldCreateUser: false } });
    if (r.error) return { ok: false as const, error: /rate|seconds/i.test(r.error.message) ? "Too many attempts. Wait a minute and try again." : "Couldn't send the code. Try again." };
    return { ok: true as const };
  });

/** Resend: only sends a new code (password already verified in step 1). */
export const resendTwoFactor = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().email().max(255) }).parse(d))
  .handler(async ({ data }) => {
    const r = await serverClient().auth.signInWithOtp({ email: data.email, options: { shouldCreateUser: false } });
    if (r.error) return { ok: false as const, error: /rate|seconds/i.test(r.error.message) ? "Wait a moment before requesting a new code." : "Couldn't send the code. Try again." };
    return { ok: true as const };
  });
