import { useEffect, useState } from "react";
import { ArrowLeft, Eye, Heart, Send, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { beatById, fmt, isDbBeat } from "./data";
import { useStore } from "./store";
import { Avatar, Cover, beatIdx } from "./ui";
import { useLiveWatch, type LiveRow } from "./live";
import { RemoteAudio, VideoEl } from "./screens-room";
import { useLiveChat } from "./livechat";

/** Watch a public live: receive-only. Viewers have no mic or camera controls at all. */
export function WatchScreen({ room }: { room: string }) {
  const s = useStore();
  const [row, setRow] = useState<LiveRow | null | undefined>(undefined);
  const w = useLiveWatch(room, s.me.username || "viewer");
  useEffect(() => {
    void supabase.from("live_sessions").select("*").eq("room_id", room).eq("visibility", "public").maybeSingle().then(({ data }) => setRow((data as LiveRow | null) ?? null));
  }, [room]);
  const b = beatById(w.beat?.beat ?? row?.beat_key ?? "");
  // Play the shared beat locally, following the performers' play/pause
  useEffect(() => {
    if (!w.beat || !isDbBeat(b)) return;
    if (s.current?.id !== b.id) { if (w.beat.playing) s.play(b); }
    else if (s.playing !== w.beat.playing) s.setPlaying(w.beat.playing);
  }, [w.beat?.beat, w.beat?.playing, s.current?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { s.stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ended = w.ended || row === null;
  // Viewers' comments stay on screen longer than in the call overlay
  const chat = useLiveChat(room, !ended, s.me.username || "viewer", { ttlScale: 1.8, cap: 12 });
  const [txt, setTxt] = useState("");
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  const secs = row ? Math.max(0, Math.floor((now - new Date(row.started_at).getTime()) / 1000)) : 0;
  const names = (w.performers.length ? w.performers : row?.participants ?? []).slice(0, 2);
  const tiles: (string | null)[] = names.length >= 2 ? names : [names[0] ?? null, null];
  const send = () => { chat.send(txt); setTxt(""); };

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-background safe-top animate-fade-up" style={{ height: "100dvh" }}>
      <div className="flex shrink-0 items-center justify-between px-4 py-2">
        <button onClick={s.pop} aria-label="Back" className="press grid h-9 w-9 place-items-center rounded-full bg-surface"><ArrowLeft className="h-5 w-5" /></button>
        {!ended && <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="flex items-center gap-1 rounded-full bg-primary px-2 py-1 text-primary-foreground"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary-foreground" />LIVE {fmt(secs)}</span>
          <span className="flex items-center gap-1 rounded-full bg-surface px-2 py-1"><Eye className="h-3 w-3" />{w.viewers}</span>
        </div>}
      </div>
      {ended ? (
        <div className="px-6 py-20 text-center"><p className="font-display text-2xl font-bold">This live has ended</p><p className="mt-2 text-sm text-muted-foreground">It's no longer in Watch Lives.</p>
          <button onClick={s.pop} className="press mt-6 rounded-full bg-surface-2 px-6 py-3 font-semibold">Back</button></div>
      ) : (<>
        <p className="shrink-0 truncate px-4 font-display text-xl font-bold">{row?.participants?.[0] ? `@${row.participants[0]}` : row?.title || "Live"}</p>
        <p className="shrink-0 px-4 text-xs text-muted-foreground">Watching · you can't be seen or heard</p>
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-2 px-3 py-3">
          {tiles.map((n, i) => {
            if (!n) return <div key={`w${i}`} className="grid min-h-0 place-items-center rounded-2xl border border-border bg-surface text-sm text-muted-foreground">Waiting for opponent…</div>;
            const st = w.streams[n];
            const live = st?.video && st.video.getVideoTracks()[0]?.readyState === "live";
            return (
              <div key={n} className="relative min-h-0 overflow-hidden rounded-2xl border border-border bg-surface">
                {live ? <VideoEl stream={st!.video!} /> : <div className="absolute inset-0 grid place-items-center"><Avatar name={n} size={72} /></div>}
                {st?.audio && <RemoteAudio stream={st.audio} />}
                <span className="absolute bottom-2 left-2 max-w-[85%] truncate rounded-full bg-background/70 px-2.5 py-1 text-xs font-semibold backdrop-blur">@{n}</span>
              </div>
            );
          })}
        </div>
        {names.length > 0 && Object.keys(w.streams).length === 0 && <p className="shrink-0 pb-1 text-center text-[11px] text-muted-foreground">Connecting… (lives allow up to 10 viewers)</p>}
        <div className="mx-4 flex shrink-0 items-center gap-2 rounded-2xl bg-surface p-2">
          <Cover index={beatIdx(b)} title={b.title} src={b.cover ?? null} size={34} rounded="rounded-lg" />
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{b.title}</p><p className="truncate text-[11px] text-muted-foreground">@{b.producer} · {b.bpm} BPM</p></div>
          <span className="flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold"><Users className="h-3.5 w-3.5" />0 waiting</span>
        </div>
        <div aria-live="polite" className="mx-4 mt-2 flex h-24 shrink-0 flex-col justify-end gap-1.5 overflow-hidden" style={{ maskImage: "linear-gradient(transparent, black 35%)" }}>
          {chat.msgs.map((m) => <p key={m.id} className="animate-fade-up text-sm"><span className="font-semibold text-purple-light">@{m.from}</span> <span className="break-words">{m.text}</span></p>)}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex shrink-0 items-center gap-2 px-4 pt-2 safe-bottom">
          <input value={txt} onChange={(e) => setTxt(e.target.value)} maxLength={120} placeholder="Write a comment…" className="min-w-0 flex-1 rounded-full bg-surface px-4 py-3 text-sm outline-none placeholder:text-muted-foreground" />
          <button type="submit" aria-label="Send" className="press grid h-11 w-11 place-items-center rounded-full bg-surface"><Send className="h-5 w-5" /></button>
          <button type="button" onClick={() => chat.send("❤️")} aria-label="Reaction" className="press grid h-11 w-11 place-items-center rounded-full bg-primary"><Heart className="h-5 w-5" fill="currentColor" /></button>
        </form>
      </>)}
    </div>
  );
}
