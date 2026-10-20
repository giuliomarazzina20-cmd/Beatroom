import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type ChatMsg = { id: string; from: string; text: string; emoji: boolean; ttl: number };

const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\u200d|\ufe0f|\s)+$/u;
export const isEmojiOnly = (t: string) => EMOJI_ONLY.test(t) && /\p{Extended_Pictographic}/u.test(t);

/** Lifetime in ms: emoji are brief; text stays longer when chat is quiet, shorter when busy. */
export function chatTtl(emoji: boolean, recentCount: number) {
  if (emoji) return 1800;
  return Math.max(2500, 7000 - recentCount * 600);
}
/** How many comments may be on screen at once given current activity. */
export const chatCap = (recentCount: number) => (recentCount > 8 ? 4 : recentCount > 4 ? 5 : 6);

/** Live comments for public sessions, on their own channel so they never touch call/beat signaling. */
export function useLiveChat(room: string | undefined, on: boolean, me: string, opts: { ttlScale?: number; cap?: number } = {}) {
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const chRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const recent = useRef<number[]>([]);
  const scale = opts.ttlScale ?? 1, capN = opts.cap;
  const add = useCallback((from: string, text: string) => {
    const now = Date.now();
    recent.current = recent.current.filter((t) => now - t < 10000).concat(now);
    const emoji = isEmojiOnly(text);
    const m: ChatMsg = { id: `${now}-${Math.random().toString(36).slice(2, 6)}`, from, text: text.slice(0, 120), emoji, ttl: Math.round(chatTtl(emoji, recent.current.length) * (emoji ? 1 : scale)) };
    setMsgs((l) => l.concat(m).slice(-(capN ?? chatCap(recent.current.length))));
    window.setTimeout(() => setMsgs((l) => l.filter((x) => x.id !== m.id)), m.ttl);
  }, []);
  useEffect(() => {
    if (!room || !on) return;
    const c = supabase.channel(`br-chat-${room}`, { config: { broadcast: { self: false } } });
    c.on("broadcast", { event: "msg" }, ({ payload }) => { const p = payload as { from?: string; text?: string }; if (p.text?.trim()) add(String(p.from ?? "viewer"), p.text.trim()); }).subscribe();
    chRef.current = c;
    return () => { chRef.current = null; void supabase.removeChannel(c); setMsgs([]); };
  }, [room, on, add]);
  const send = useCallback((text: string) => {
    const t = text.trim().slice(0, 120); if (!t) return;
    void chRef.current?.send({ type: "broadcast", event: "msg", payload: { from: me, text: t } });
    add(me, t);
  }, [me, add]);
  return { msgs, send };
}

/** Bottom-right overlay: newest at the bottom, older drift up and fade; emoji float quickly. */
export function ChatOverlay({ msgs, className = "" }: { msgs: ChatMsg[]; className?: string }) {
  return (
    <div aria-live="polite" className={`pointer-events-none flex max-h-[38%] w-[62%] max-w-[260px] flex-col items-end justify-end gap-1 overflow-hidden ${className}`}>
      {msgs.map((m) => m.emoji ? (
        <span key={m.id} className="text-3xl drop-shadow" style={{ animation: `br-emoji ${m.ttl}ms ease-out forwards` }}>{m.text}</span>
      ) : (
        <span key={m.id} className="max-w-full rounded-2xl bg-background/45 px-2.5 py-1 text-xs leading-snug backdrop-blur-md" style={{ animation: `br-chat ${m.ttl}ms ease-out forwards` }}>
          <b className="mr-1 font-semibold text-purple-light">@{m.from}</b><span className="break-words">{m.text}</span>
        </span>
      ))}
    </div>
  );
}
