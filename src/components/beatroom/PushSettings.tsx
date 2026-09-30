import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { pushState, enablePush, disablePush, type PushState } from "./push";

const MSG: Record<PushState, string> = {
  on: "Notifications are on for this device. You'll get follows, Buddies, new beats, ratings, saves, uses and comments even when Beat Room is closed.",
  off: "Get notified when Beat Room is closed.",
  denied: "Notifications are blocked. Allow them for Beat Room in your browser or phone settings, then come back.",
  unsupported: "This browser can't receive notifications. Try Chrome, Edge, Firefox or Safari.",
  "install-ios": "Install Beat Room on your Home Screen and allow notifications to receive updates when the app is closed. In Safari tap Share → Add to Home Screen, then open Beat Room from its icon.",
  "open-in-tab": "Open Beat Room in its own tab or the published app to turn on notifications.",
};

export function PushSettings({ toast }: { toast: (m: string) => void }) {
  const [st, setSt] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void pushState().then(setSt); }, []);
  if (!st) return null;
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    try { await f(); } catch { toast("Couldn't change notifications. Try again."); }
    const n = await pushState(); setSt(n); setBusy(false);
  };
  return (
    <div className="mt-4 rounded-2xl border border-border bg-surface p-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Notifications</p>
      <p className="mt-1 text-xs text-muted-foreground">{MSG[st]}</p>
      {st === "off" && <button disabled={busy} onClick={() => run(async () => { const r = await enablePush(); if (r === "on") toast("Notifications on"); })} className="press glow-red mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3 font-semibold text-primary-foreground disabled:opacity-60"><Bell className="h-4 w-4" />{busy ? "…" : "Enable notifications"}</button>}
      {st === "on" && <button disabled={busy} onClick={() => run(async () => { await disablePush(); toast("Notifications off on this device"); })} className="press mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-surface-2 py-3 font-semibold disabled:opacity-60"><BellOff className="h-4 w-4" />{busy ? "…" : "Turn off on this device"}</button>}
    </div>
  );
}
