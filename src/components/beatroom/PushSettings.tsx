import { useEffect, useRef, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { pushState, enablePush, disablePush, type PushState } from "./push";
import { sendTestPush } from "@/lib/push.functions";

const MSG: Record<PushState, string> = {
  on: "Notifications are on for this device. You'll get follows, Buddies, new beats, ratings, saves, uses and comments even when Beat Room is closed.",
  off: "Get notified when Beat Room is closed.",
  denied: "Notifications are blocked. Allow them for Beat Room in your browser or phone settings, then come back.",
  unsupported: "This browser can't receive notifications. Try Chrome, Edge, Firefox or Safari.",
  "install-ios": "Install Beat Room on your Home Screen and allow notifications to receive updates when the app is closed. In Safari tap Share → Add to Home Screen, then open Beat Room from its icon.",
  "open-in-tab": "Open Beat Room in its own tab or the published app to turn on notifications.",
};

const FIRST_SECONDS = 8; // Test Notification 1 · waits this long before it is sent
const SECOND_SECONDS = 15; // Test Notification 2 · waits this long after Test Notification 1
const THIRD_SECONDS = 8; // Test Notification 3 · unchanged

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function PushSettings({ toast }: { toast: (m: string) => void }) {
  const sendTest = useServerFn(sendTestPush);
  const [st, setSt] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Record<number, number>>({});
  const [inFlight, setInFlight] = useState<Record<number, boolean>>({});
  type Prefs = { freestyle_invites: boolean; beat_ratings: boolean; followed_producer_new_beats: boolean };
  const [prefs, setPrefs] = useState<Prefs>({ freestyle_invites: true, beat_ratings: true, followed_producer_new_beats: true });
  const [uid, setUid] = useState<string | null>(null);
  const [producer, setProducer] = useState(false);
  const sentAt = useRef<Record<number, number>>({});
  const running = useRef<Record<number, boolean>>({});
  const timers = useRef<number[]>([]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    const list = timers.current;
    return () => {
      alive.current = false;
      list.forEach((t) => window.clearInterval(t));
    };
  }, []);
  useEffect(() => {
    void pushState().then(setSt);
    void (async () => {
      const { data: u } = await supabase.auth.getUser(); const id = u.user?.id; if (!id) return; setUid(id);
      const [{ data: p }, { data: pr }] = await Promise.all([
        supabase.from("notification_preferences" as never).select("freestyle_invites,beat_ratings,followed_producer_new_beats").eq("user_id", id).maybeSingle(),
        supabase.from("profiles").select("role").eq("id", id).maybeSingle(),
      ]);
      if (p) setPrefs(p as Prefs);
      setProducer(pr?.role === "producer" || pr?.role === "both");
    })();
  }, []);
  const setPref = async (k: keyof Prefs, v: boolean) => {
    if (!uid) return; const next = { ...prefs, [k]: v }; setPrefs(next);
    const { error } = await supabase.from("notification_preferences" as never).upsert({ user_id: uid, ...next } as never);
    if (error) { setPrefs(prefs); toast("Couldn't save. Try again."); }
  };
  const Row = ({ k, t, d }: { k: keyof Prefs; t: string; d: string }) => (
    <label className="mt-3 flex items-start gap-3">
      <span className="flex-1"><span className="block text-sm font-semibold">{t}</span><span className="block text-xs text-muted-foreground">{d}</span></span>
      <input type="checkbox" checked={prefs[k]} onChange={(e) => void setPref(k, e.target.checked)} className="mt-1 h-5 w-5 accent-primary" />
    </label>
  );
  if (!st) return null;
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    try { await f(); } catch (e) { toast(`Couldn't change notifications: ${e instanceof Error ? e.message : String(e)}`.slice(0, 160)); }
    const n = await pushState(); setSt(n); setBusy(false);
  };
  const test = async (variant: 1 | 2 | 3) => {
    if (running.current[variant]) return;
    running.current[variant] = true;
    const now = Date.now();
    let at: number;
    if (variant === 2 && sentAt.current[1]) {
      const target = sentAt.current[1] + SECOND_SECONDS * 1000;
      at = target > now ? target : now + SECOND_SECONDS * 1000;
    } else if (variant === 2) {
      at = now + SECOND_SECONDS * 1000;
    } else {
      at = now + (variant === 1 ? FIRST_SECONDS : THIRD_SECONDS) * 1000;
    }
    if (variant === 1) sentAt.current[1] = at;
    setPending((p) => ({ ...p, [variant]: Math.max(1, Math.round((at - now) / 1000)) }));
    const tick = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((at - Date.now()) / 1000));
      setPending((p) => ({ ...p, [variant]: left }));
      if (left === 0) window.clearInterval(tick);
    }, 200);
    timers.current.push(tick);
    await wait(Math.max(0, at - Date.now()));
    window.clearInterval(tick);
    timers.current = timers.current.filter((t) => t !== tick);
    setPending((p) => { const n = { ...p }; delete n[variant]; return n; });
    if (!alive.current) { running.current[variant] = false; return; }
    if (variant === 1) sentAt.current[1] = Date.now();
    setInFlight((p) => ({ ...p, [variant]: true }));
    try {
      const r = await sendTest({ data: { variant } });
      if (!r.devices) toast("This device isn't registered yet. Tap Enable notifications again.");
      else if (r.sent) toast("Notification sent.");
      else toast(`Push service refused (${(r.codes ?? []).join(", ") || r.error}). Turn notifications off and on again.`);
    } catch (e) { toast(`Couldn't send: ${e instanceof Error ? e.message : String(e)}`.slice(0, 160)); }
    setInFlight((p) => { const n = { ...p }; delete n[variant]; return n; });
    running.current[variant] = false;
  };
  const label = (v: 1 | 2 | 3) => {
    if (pending[v]) return `Sending in ${pending[v]}s…`;
    if (inFlight[v]) return "Sending…";
    return `Test Notification ${v} · ${["New beat", "Freestyle invite", "Beat rating"][v - 1]}`;
  };
  return (
    <div className="mt-4 rounded-2xl border border-border bg-surface p-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Notifications</p>
      <p className="mt-2 text-sm font-semibold">Push notifications · <span className={st === "on" ? "text-primary" : "text-muted-foreground"}>{st === "on" ? "Enabled on this device" : st === "denied" ? "Blocked" : "Disabled"}</span></p>
      <p className="mt-1 text-xs text-muted-foreground">{MSG[st]}</p>
      {st === "off" && <button disabled={busy} onClick={() => run(async () => { const r = await enablePush(); if (r === "on") toast("Notifications on"); else if (r === "denied") toast("Notifications were blocked."); })} className="press glow-red mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3 font-semibold text-primary-foreground disabled:opacity-60"><Bell className="h-4 w-4" />{busy ? "…" : "Enable notifications"}</button>}
      {st === "on" && <div className="mt-3 grid gap-2">{([1, 2, 3] as const).map((v) => (
        <button key={v} disabled={busy || !!pending[v] || !!inFlight[v]} onClick={() => void test(v)} className="press flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3 font-semibold text-primary-foreground disabled:opacity-60"><Bell className="h-4 w-4" />{label(v)}</button>
      ))}</div>}
      {st === "on" && <button disabled={busy} onClick={() => run(async () => { await disablePush(); toast("Notifications off on this device"); })} className="press mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-surface-2 py-3 font-semibold disabled:opacity-60"><BellOff className="h-4 w-4" />{busy ? "…" : "Turn off on this device"}</button>}
      <Row k="freestyle_invites" t="Freestyle invites" d="Notify me when someone invites me to a Beat Room." />
      {producer && <Row k="beat_ratings" t="Beat ratings" d="Notify me when someone rates one of my beats." />}
      <Row k="followed_producer_new_beats" t="New beats from Producers I follow" d="Notify me when a Producer I follow publishes a new beat." />
    </div>
  );
}
