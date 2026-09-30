import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/beatroom/ui";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Reset password — Beat Room" },
      { name: "description", content: "Choose a new password for your Beat Room account." },
      { property: "og:title", content: "Reset password — Beat Room" },
      { property: "og:description", content: "Choose a new password for your Beat Room account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

const input = "mt-1 w-full rounded-2xl border border-transparent bg-surface px-4 py-3 text-base outline-none focus:border-purple";

function ResetPassword() {
  const nav = useNavigate();
  const [state, setState] = useState<"checking" | "ready" | "expired" | "done">("checking");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search.slice(1));
    if (params.get("error") || params.get("error_code")) { setState("expired"); return; }
    const { data: sub } = supabase.auth.onAuthStateChange((ev, session) => {
      if (ev === "PASSWORD_RECOVERY" || (session && ev === "SIGNED_IN")) setState("ready");
    });
    const t = window.setTimeout(async () => {
      const { data } = await supabase.auth.getSession();
      setState((s) => (s === "checking" ? (data.session ? "ready" : "expired") : s));
    }, 1500);
    return () => { sub.subscription.unsubscribe(); window.clearTimeout(t); };
  }, []);

  const save = async () => {
    setErr(null);
    if (pw.length < 6) return setErr("Password must be at least 6 characters");
    if (pw !== pw2) return setErr("Passwords don't match");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setErr(/same/i.test(error.message) ? "Choose a password different from your old one." : /weak|pwned|leak/i.test(error.message) ? "That password is too easy to guess. Try another." : "Couldn't update your password. Request a new link.");
    setState("done");
  };

  return (
    <div className="min-h-dvh bg-background safe-top">
      <div className="mx-auto w-full max-w-md px-5 pb-10 pt-2">
        <div className="flex items-center gap-2"><Logo className="h-9 w-9" /><span className="font-display text-xl font-bold tracking-tight">Beat Room</span></div>
        <h1 className="mt-10 font-display text-3xl font-bold tracking-tight">Reset password</h1>
        {state === "checking" && <p className="mt-4 text-sm text-muted-foreground">Checking your link…</p>}
        {state === "expired" && (
          <div className="mt-6 rounded-3xl border border-border bg-surface p-5">
            <p className="font-display text-lg font-bold">This link has expired</p>
            <p className="mt-1 text-sm text-muted-foreground">Reset links work once and only for a short time. Request a new one from the sign-in page.</p>
            <button onClick={() => nav({ to: "/", replace: true })} className="press mt-4 w-full rounded-full bg-primary py-3 font-semibold text-primary-foreground">Back to sign in</button>
          </div>
        )}
        {state === "ready" && (
          <div className="mt-6 space-y-4">
            <label className="block"><span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">New password</span><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="At least 6 characters" className={input} /></label>
            <label className="block"><span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Repeat password</span><input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} className={input} /></label>
            {err && <p className="text-sm text-primary">{err}</p>}
            <button disabled={busy} onClick={save} className="press glow-red w-full rounded-full bg-primary py-4 font-display text-lg font-bold text-primary-foreground disabled:opacity-60">{busy ? "…" : "Save new password"}</button>
          </div>
        )}
        {state === "done" && (
          <div className="mt-6 rounded-3xl border border-border bg-surface p-5">
            <p className="font-display text-lg font-bold">Password updated</p>
            <p className="mt-1 text-sm text-muted-foreground">You're signed in with your new password.</p>
            <button onClick={() => nav({ to: "/", replace: true })} className="press mt-4 w-full rounded-full bg-primary py-3 font-semibold text-primary-foreground">Open Beat Room</button>
          </div>
        )}
      </div>
    </div>
  );
}
