import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { GENRES } from "./data";
import type { Me } from "./store";
import type { Role } from "./social";
import { Logo, fileToDataUrl, validUsername } from "./ui";
import { startTwoFactor, resendTwoFactor } from "@/lib/twofa.functions";

const input = "mt-1 w-full rounded-2xl border border-transparent bg-surface px-4 py-3 text-base outline-none focus:border-purple";
const label = "text-xs font-semibold uppercase tracking-widest text-muted-foreground";

function Brand() {
  return <div className="flex items-center gap-2 pt-2"><Logo splashTarget className="h-9 w-9" /><span className="font-display text-xl font-bold tracking-tight">Beat Room</span></div>;
}

/** Sign in / sign up with email or Google */
export function AuthScreen() {
  const [mode, setMode] = useState<"in" | "up" | "forgot" | "code">("up");
  const [resetSent, setResetSent] = useState(false);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [expires, setExpires] = useState(0);
  const [isSignup, setIsSignup] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (mode !== "code") return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [mode]);
  const left = Math.max(0, Math.ceil((expires - now) / 1000));
  const verify = async (c = code) => {
    setErr(null);
    if (!/^\d{6}$/.test(c)) return setErr("Enter the 6-digit code");
    if (left === 0) return setErr("Code expired. Tap Resend Code.");
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: c, type: isSignup ? "signup" : "email" });
    setBusy(false);
    if (error) { setCode(""); setErr(/expired/i.test(error.message) ? "Code expired. Tap Resend Code." : "Invalid or already used code"); }
  };
  const resend = async () => {
    setErr(null); setBusy(true);
    try {
      const r = isSignup
        ? await supabase.auth.resend({ type: "signup", email: email.trim() }).then(({ error }) => error ? { ok: false as const, error: "Wait a moment before requesting a new code." } : { ok: true as const })
        : await resendTwoFactor({ data: { email: email.trim() } });
      if (!r.ok) setErr(r.error); else { setCode(""); setExpires(Date.now() + 120_000); setNow(Date.now()); }
    } catch { setErr("Couldn't send the code. Try again."); }
    setBusy(false);
  };


  const submit = async () => {
    setErr(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr("Enter a valid email");
    if (pw.length < 6) return setErr("Password must be at least 6 characters");
    setBusy(true);
    if (mode === "up") {
      const { data, error } = await supabase.auth.signUp({ email: email.trim(), password: pw, options: { emailRedirectTo: window.location.origin } });
      if (error) setErr(/registered|exists/i.test(error.message) ? "This email already has an account. Sign in." : error.message);
      else if (!data.session) { setIsSignup(true); setCode(""); setExpires(Date.now() + 120_000); setNow(Date.now()); setMode("code"); }
    } else {
      try {
        const r = await startTwoFactor({ data: { email: email.trim(), password: pw } });
        if (!r.ok) setErr(r.error);
        else { setIsSignup(false); setCode(""); setExpires(Date.now() + 120_000); setNow(Date.now()); setMode("code"); }
      } catch { setErr("Couldn't sign in. Try again."); }
    }
    setBusy(false);
  };
  const sendReset = async () => {
    setErr(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr("Enter a valid email");
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    if (error) setErr(/rate/i.test(error.message) ? "Too many attempts. Wait a minute and try again." : "Couldn't send the email. Try again.");
    else setResetSent(true);
  };
  const google = async () => {
    setErr(null);
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (r.error) setErr("Google sign-in failed. Try again.");
  };

  return (
    <div className="no-scrollbar absolute inset-0 z-40 overflow-y-auto overflow-x-hidden bg-background safe-top">
      <div className="mx-auto w-full max-w-md px-5 pb-10 animate-fade-up">
        <Brand />
        <h1 className="mt-10 font-display text-4xl font-bold tracking-tight">Beat the <span className="text-primary">distance.</span></h1>
        <p className="mt-2 text-sm text-muted-foreground">{mode === "up" ? "Create your account and start freestyling with anyone, anywhere." : "Welcome back. Sign in to your Beat Room."}</p>
        {mode === "code" ? (
          <div className="mt-8">
            <p className="font-display text-xl font-bold">Enter the 6-digit code</p>
            <p className="mt-1 text-sm text-muted-foreground">We just emailed a 6-digit code to <span className="text-foreground">{email}</span>. Open the email and type the code here.</p>
            <input value={code} inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} placeholder="••••••"
              onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); if (v.length === 6) verify(v); }}
              onKeyDown={(e) => e.key === "Enter" && verify()}
              className={`${input} mt-4 text-center font-display text-3xl font-bold tracking-[0.5em]`} />
            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="tabular-nums text-muted-foreground">{left > 0 ? `Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "Code expired"}</span>
              <button disabled={left > 0 || busy} onClick={resend} className="press font-semibold text-foreground disabled:text-muted-foreground disabled:opacity-60">Resend Code</button>
            </div>
            {err && <p className="mt-3 text-sm text-primary">{err}</p>}
            <button disabled={busy || left === 0} onClick={() => verify()} className="press glow-red mt-6 w-full rounded-full bg-primary py-4 font-display text-lg font-bold text-primary-foreground disabled:opacity-60">{busy ? "…" : "Verify"}</button>
            <button onClick={() => { setMode("in"); setErr(null); setCode(""); }} className="press mt-4 w-full text-center text-sm text-muted-foreground">Back to sign in</button>
          </div>
        ) : mode === "forgot" ? (
          resetSent ? (
            <div className="mt-8 rounded-3xl border border-border bg-surface p-5">
              <p className="font-display text-lg font-bold">Check your email</p>
              <p className="mt-1 text-sm text-muted-foreground">If an account exists for <span className="text-foreground">{email}</span>, we sent a password reset link. Open it on this device to choose a new password.</p>
              <button onClick={() => { setResetSent(false); setMode("in"); }} className="press mt-4 w-full rounded-full bg-surface-2 py-3 font-semibold">Back to sign in</button>
            </div>
          ) : (
            <div className="mt-8">
              <p className="font-display text-xl font-bold">Forgot password?</p>
              <p className="mt-1 text-sm text-muted-foreground">Enter your account email and we'll send you a reset link.</p>
              <label className="mt-4 block"><span className={label}>Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendReset()} autoCapitalize="none" placeholder="you@email.com" className={input} /></label>
              {err && <p className="mt-3 text-sm text-primary">{err}</p>}
              <button disabled={busy} onClick={sendReset} className="press glow-red mt-6 w-full rounded-full bg-primary py-4 font-display text-lg font-bold text-primary-foreground disabled:opacity-60">{busy ? "…" : "Send reset link"}</button>
              <button onClick={() => { setMode("in"); setErr(null); }} className="press mt-4 w-full text-center text-sm text-muted-foreground">Back to sign in</button>
            </div>
          )
        ) : sent ? (
          <div className="mt-8 rounded-3xl border border-border bg-surface p-5">
            <p className="font-display text-lg font-bold">Check your email</p>
            <p className="mt-1 text-sm text-muted-foreground">We sent a confirmation link to <span className="text-foreground">{email}</span>. Open it to activate your account, then come back here.</p>
            <button onClick={() => { setSent(false); setMode("in"); }} className="press mt-4 w-full rounded-full bg-surface-2 py-3 font-semibold">Back to sign in</button>
          </div>
        ) : (
          <>
            <button onClick={google} className="press mt-8 flex w-full items-center justify-center gap-3 rounded-full bg-foreground py-3.5 font-semibold text-background">
              <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.6 6.7 2.6 12s4.2 9.5 9.4 9.5c5.4 0 9-3.8 9-9.2 0-.6-.1-1.1-.2-1.6H12z" /></svg>
              Continue with Google
            </button>
            <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or with email<span className="h-px flex-1 bg-border" /></div>
            <div className="space-y-4">
              <label className="block"><span className={label}>Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoCapitalize="none" placeholder="you@email.com" className={input} /></label>
              <label className="block"><span className={label}>Password</span><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} placeholder="At least 6 characters" className={input} /></label>
            </div>
            {mode === "in" && <button onClick={() => { setMode("forgot"); setErr(null); }} className="press mt-2 text-sm font-semibold text-muted-foreground hover:text-foreground">Forgot password?</button>}
            {err && <p className="mt-3 text-sm text-primary">{err}</p>}
            <button disabled={busy} onClick={submit} className="press glow-red mt-6 w-full rounded-full bg-primary py-4 font-display text-lg font-bold text-primary-foreground disabled:opacity-60">{busy ? "…" : mode === "up" ? "Create account" : "Sign in"}</button>
            <button onClick={() => { setMode(mode === "up" ? "in" : "up"); setErr(null); }} className="press mt-4 w-full text-center text-sm text-muted-foreground">
              {mode === "up" ? <>Already have an account? <span className="font-semibold text-foreground">Sign in</span></> : <>New to Beat Room? <span className="font-semibold text-foreground">Create account</span></>}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export const ROLE_OPTIONS: { v: Role; t: string; d: string }[] = [
  { v: "freestyler", t: "Freestyler", d: "I freestyle on beats and join Beat Rooms." },
  { v: "producer", t: "Producer", d: "I create beats for freestylers." },
  { v: "both", t: "Freestyler + Producer", d: "I do both." },
];

export function RolePicker({ value, onChange }: { value: Role | null; onChange: (r: Role) => void }) {
  return (
    <div className="mt-2 space-y-2">
      {ROLE_OPTIONS.map((o) => (
        <button key={o.v} type="button" onClick={() => onChange(o.v)} className={`press flex w-full items-center gap-3 rounded-2xl border p-4 text-left ${value === o.v ? "border-primary bg-primary/10" : "border-border bg-surface"}`}>
          <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${value === o.v ? "border-primary" : "border-muted-foreground"}`}>{value === o.v && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}</span>
          <span><span className="block font-display font-bold">{o.t}</span><span className="block text-xs text-muted-foreground">{o.d}</span></span>
        </button>
      ))}
    </div>
  );
}

/** Large circular avatar picker: shows exactly how the final photo will look */
export function AvatarPicker({ photo, onPick, name }: { photo: string | null; onPick: (p: string) => void; name: string }) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col items-center gap-2">
      <button type="button" onClick={() => fileRef.current?.click()} className="press relative" aria-label="Add profile photo">
        <div className="grid h-28 w-28 place-items-center overflow-hidden rounded-full border-2 border-dashed border-border bg-surface ring-2 ring-primary ring-offset-4 ring-offset-background">
          {photo ? <img src={photo} alt="" className="h-full w-full object-cover object-center" /> : name.trim() ? <span className="font-display text-3xl font-bold">{name.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase()}</span> : <Camera className="h-8 w-8 text-muted-foreground" />}
        </div>
        <span className="absolute bottom-0 right-0 grid h-9 w-9 place-items-center rounded-full bg-foreground text-background"><Camera className="h-4 w-4" /></span>
      </button>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) fileToDataUrl(f).then(onPick).catch(() => {}); e.target.value = ""; }} />
      <span className="text-xs font-semibold text-muted-foreground">{photo ? "Change photo" : "Add profile photo"}</span>
    </div>
  );
}

/** Profile creation after sign-up: saved to the user's account */
export function Onboarding({ uid, onDone }: { uid: string; onDone: (m: Me) => void }) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [city, setCity] = useState("");
  const [role, setRole] = useState<Role | null>(null);
  const [genres, setGenres] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [avail, setAvail] = useState<null | "checking" | "free" | "taken">(null);
  useEffect(() => {
    if (validUsername(username)) { setAvail(null); return; }
    setAvail("checking");
    const t = window.setTimeout(async () => {
      const { data } = await supabase.from("profiles").select("id").ilike("username", username.replace(/[_%]/g, "\\$&")).neq("id", uid).limit(1);
      setAvail(data?.length ? "taken" : "free");
    }, 350);
    return () => window.clearTimeout(t);
  }, [username, uid]);
  const uErr = validUsername(username) ?? (avail === "taken" ? `@${username} is already taken` : null);
  const nErr = !name.trim() ? "Enter your name" : null;
  const rErr = !role ? "Choose how you use Beat Room" : null;
  const submit = async () => {
    setTried(true); setErr(null);
    if (uErr || nErr || rErr || !role) return;
    setBusy(true);
    const row = { id: uid, display_name: name.trim(), username: username.trim(), bio: bio.trim(), city: city.trim(), role, genres, avatar_url: photo };
    const { error } = await supabase.from("profiles").insert(row);
    setBusy(false);
    if (error) { setErr(error.code === "23505" ? "That username is taken. Try another one." : "Couldn't create your profile. Try again."); return; }
    onDone({ id: uid, name: row.display_name, username: row.username, bio: row.bio, genres, instagram: "", photo, city: row.city, role });
  };
  return (
    <div className="no-scrollbar absolute inset-0 z-40 overflow-y-auto overflow-x-hidden bg-background safe-top">
      <div className="mx-auto w-full max-w-md px-5 pb-10 animate-fade-up">
        <Brand />
        <h1 className="mt-8 font-display text-3xl font-bold tracking-tight">Create your profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">Just a few seconds, then you're in.</p>
        <div className="mt-6"><AvatarPicker photo={photo} onPick={setPhoto} name={name} /></div>
        <div className="mt-6 space-y-4">
          <div>
            <span className={label}>What do you use Beat Room for?</span>
            <RolePicker value={role} onChange={setRole} />
            {tried && rErr && <span className="mt-1 block text-xs text-primary">{rErr}</span>}
          </div>
          <label className="block"><span className={label}>Display name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className={input} />
            {tried && nErr && <span className="mt-1 block text-xs text-primary">{nErr}</span>}</label>
          <label className="block"><span className={label}>Username</span>
            <div className="relative"><span className="pointer-events-none absolute left-4 top-1/2 mt-0.5 -translate-y-1/2 text-muted-foreground">@</span>
              <input value={username} onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))} autoCapitalize="none" autoCorrect="off" placeholder="your.name" className={`${input} pl-8`} /></div>
            {(tried || avail === "taken") && uErr ? <span className="mt-1 block text-xs text-primary">{uErr}</span>
              : avail === "free" ? <span className="mt-1 block text-xs text-purple-light">@{username} is available</span>
              : avail === "checking" ? <span className="mt-1 block text-xs text-muted-foreground">Checking…</span>
              : <span className="mt-1 block text-xs text-muted-foreground">3–24 characters: letters, numbers, dot and underscore.</span>}</label>
          <label className="block"><span className={label}>Bio <span className="normal-case tracking-normal">(optional)</span></span><textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={2} maxLength={140} placeholder="A couple of lines about you" className={`${input} resize-none`} /></label>
          <label className="block"><span className={label}>City <span className="normal-case tracking-normal">(optional)</span></span><input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Milan" className={input} /></label>
          <div>
            <span className={label}>Preferred genres <span className="normal-case tracking-normal">(optional)</span></span>
            <div className="mt-2 flex flex-wrap gap-2">
              {GENRES.map((g) => { const on = genres.includes(g); return <button key={g} onClick={() => setGenres(on ? genres.filter((x) => x !== g) : [...genres, g])} className={`press rounded-full border px-3 py-1.5 text-sm ${on ? "border-purple bg-purple/20 text-purple-light" : "border-border text-muted-foreground"}`}>{g}</button>; })}
            </div>
          </div>
        </div>
        {err && <p className="mt-4 text-sm text-primary">{err}</p>}
        <button disabled={busy} onClick={submit} className="press glow-red mt-8 w-full rounded-full bg-primary py-4 font-display text-lg font-bold text-primary-foreground disabled:opacity-60">{busy ? "…" : "Create account"}</button>
        <button onClick={() => supabase.auth.signOut()} className="press mt-3 w-full text-center text-xs text-muted-foreground">Use a different account</button>
      </div>
    </div>
  );
}
