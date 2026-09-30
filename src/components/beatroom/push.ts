import { supabase } from "@/integrations/supabase/client";

export const VAPID_PUBLIC = "BCu6-Z7o0Phid1q3DJLePdwMvn7BXSEjzHgIIbw8jHBPzqPJMDFLrDC9lZMDBDU9eFQi0qN5bumo_bOFmTQ1KfQ";
const SW = "/push-sw.js";

export type PushState = "on" | "off" | "denied" | "unsupported" | "install-ios" | "open-in-tab";

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
const platform = () => (isIOS() ? "ios" : /Android/.test(navigator.userAgent) ? "android" : "desktop");

function urlB64(s: string) { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, (c) => c.charCodeAt(0)); }

export async function pushState(): Promise<PushState> {
  if (typeof window === "undefined") return "unsupported";
  if (window.top !== window.self) return "open-in-tab";
  if (isIOS() && !standalone()) return "install-ios";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "off";
  const reg = await navigator.serviceWorker.getRegistration(SW);
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

async function save(sub: PushSubscription) {
  const j = sub.toJSON();
  const { error } = await supabase.rpc("register_push" as never, { _endpoint: sub.endpoint, _p256dh: j.keys?.['p256dh'], _auth: j.keys?.['auth'], _platform: platform(), _ua: navigator.userAgent.slice(0, 300) } as never);
  if (error) throw error;
}

/** Call from a tap only. */
export async function enablePush(): Promise<PushState> {
  const st = await pushState();
  if (st !== "off" && st !== "on") return st;
  const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "off";
  const reg = await navigator.serviceWorker.register(SW);
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(VAPID_PUBLIC) }));
  await save(sub);
  return "on";
}

export async function disablePush() {
  const reg = await navigator.serviceWorker?.getRegistration(SW);
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await supabase.from("push_subscriptions" as never).delete().eq("endpoint", sub.endpoint); await sub.unsubscribe(); }
}

/** On sign-in: if this device already allows notifications, attach it to the current account. */
export async function syncPush() {
  try {
    if ((await pushState()) !== "on") return;
    const reg = await navigator.serviceWorker.getRegistration(SW);
    const sub = await reg?.pushManager.getSubscription();
    if (sub) await save(sub);
  } catch { /* ignore */ }
}

/** Before sign-out: detach this device so the next account never gets the previous one's notifications. */
export async function detachPush() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration(SW);
    const sub = await reg?.pushManager.getSubscription();
    if (sub) await supabase.from("push_subscriptions" as never).delete().eq("endpoint", sub.endpoint);
  } catch { /* ignore */ }
}
