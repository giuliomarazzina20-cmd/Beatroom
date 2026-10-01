import { useEffect, useState } from "react";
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

export function PushSettings({ toast }: { toast: (m: string) => void }) {
  const sendTest = useServerFn(sendTestPush);
  const [st, setSt] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState<1 | 2 | 3 | null>(null);
  const [count, setCount] = useState(0);
  type Prefs = { freestyle_invites: boolean; beat_ratings: boolean; followed_producer_new_beats: boolean };
  const [prefs, setPrefs] = useState<Prefs>({ freestyle_invites: true, beat_ratings: true, followed_producer_new_beats: true });
  const [uid, setUid] = useState<string | null>(null);
  const [producer, setProducer] = useState(false);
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
    if (sending) return;
    setSending(variant);
    for (let s = 8; s > 0; s--) { setCount(s); await new Promise((r) => setTimeout(r, 1000)); }
    setCount(0);
    try {
      const r = await sendTest({ data: { variant } });
      if (!r.devices) toast("This device isn't registered yet. Tap Enable notifications again.");
      else if (r.sent) toast("Notification sent.");
      else toast(`Push service refused (${(r.codes ?? []).join(", ") || r.error}). Turn notifications off and on again.`);
    } catch (e) { toast(`Couldn't send: ${e instanceof Error ? e.message : String(e)}`.slice(0, 160)); }
    setSending(null);
  };
  return (
    <div className="mt-4 rounded-2xl border border-border bg-surface p-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Notifications</p>
      <p className="mt-2 text-sm font-semibold">Push notifications · <span className={st === "on" ? "text-primary" : "text-muted-foreground"}>{st === "on" ? "Enabled on this device" : st === "denied" ? "Blocked" : "Disabled"}</span></p>
      <p className="mt-1 text-xs text-muted-foreground">{MSG[st]}</p>
      {st === "off" && <button disabled={busy} onClick={() => run(async () => { const r = await enablePush(); if (r === "on") toast("Notifications on"); else if (r === "denied") toast("Notifications were blocked."); })} className="press glow-red mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3 font-semibold text-primary-foreground disabled:opacity-60"><Bell className="h-4 w-4" />{busy ? "…" : "Enable notifications"}</button>}
      {st === "on" && <div className="mt-3 grid gap-2">{([1, 2, 3] as const).map((v) => (
        <button key={v} disabled={busy || sending !== null} onClick={() => void test(v)} className="press flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3 font-semibold text-primary-foreground disabled:opacity-60"><Bell className="h-4 w-4" />{sending === v ? (count ? `Sending in ${count}s…` : "Sending…") : `Test Notification ${v} · ${["New beat", "Freestyle invite", "Beat rating"][v - 1]}`}</button>
      ))}</div>}
      {st === "on" && <button disabled={busy} onClick={() => run(async () => { await disablePush(); toast("Notifications off on this device"); })} className="press mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-surface-2 py-3 font-semibold disabled:opacity-60"><BellOff className="h-4 w-4" />{busy ? "…" : "Turn off on this device"}</button>}
      <Row k="freestyle_invites" t="Freestyle invites" d="Notify me when someone invites me to a Beat Room." />
      {producer && <Row k="beat_ratings" t="Beat ratings" d="Notify me when someone rates one of my beats." />}
      <Row k="followed_producer_new_beats" t="New beats from Producers I follow" d="Notify me when a Producer I follow publishes a new beat." />
    </div>
  );
}
