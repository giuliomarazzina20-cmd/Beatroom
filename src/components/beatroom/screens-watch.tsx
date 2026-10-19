import { useEffect, useState } from "react";
import { Eye, Headphones } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { beatById, isDbBeat } from "./data";
import { useStore } from "./store";
import { Avatar, Cover, Screen, Wave, beatIdx } from "./ui";
import { useLiveWatch, type LiveRow } from "./live";
import { RemoteAudio, VideoEl } from "./screens-room";
import { useLiveChat, ChatOverlay } from "./livechat";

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
  const chat = useLiveChat(room, !ended, s.me.username || "viewer");
  const [txt, setTxt] = useState("");
  const names = w.performers.length ? w.performers : row?.participants ?? [];
  return (
    <Screen onBack={s.pop} title={row?.title || "Live"} sub={ended ? "Ended" : "Watching · you can't be seen or heard"}>
      {ended ? (
        <div className="px-6 py-20 text-center"><p className="font-display text-2xl font-bold">This live has ended</p><p className="mt-2 text-sm text-muted-foreground">It's no longer in Watch Lives.</p>
          <button onClick={s.pop} className="press mt-6 rounded-full bg-surface-2 px-6 py-3 font-semibold">Back</button></div>
      ) : (
        <div className="px-4 pb-40 pt-3">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-full bg-primary px-2.5 py-1 text-xs font-bold text-primary-foreground"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary-foreground" />LIVE</span>
            <span className="flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold"><Eye className="h-3 w-3" />{w.viewers}</span>
          </div>
          <div className="relative">
          <div className={`grid gap-2 ${names.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
            {names.map((n) => {
              const st = w.streams[n];
              return (
                <div key={n} className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-border bg-surface">
                  {st?.video && st.video.getVideoTracks()[0]?.readyState === "live" ? <VideoEl stream={st.video} /> : <div className="absolute inset-0 grid place-items-center"><Avatar name={n} size={72} /></div>}
                  {st?.audio && <RemoteAudio stream={st.audio} />}
                  <span className="absolute bottom-2 left-2 rounded-full bg-background/70 px-2.5 py-1 text-xs font-semibold backdrop-blur">@{n}</span>
                </div>
              );
            })}
          </div>
          <ChatOverlay msgs={chat.msgs} className="absolute bottom-2 right-2 z-10" />
          </div>
          <form onSubmit={(e) => { e.preventDefault(); chat.send(txt); setTxt(""); }} className="mt-3 flex items-center gap-2">
            {["🔥", "😂", "❤️"].map((em) => <button key={em} type="button" aria-label={`React ${em}`} onClick={() => chat.send(em)} className="press grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface text-lg">{em}</button>)}
            <input value={txt} onChange={(e) => setTxt(e.target.value)} maxLength={120} placeholder="Comment…" className="min-w-0 flex-1 rounded-full border border-border bg-surface px-4 py-2.5 text-sm outline-none focus:border-primary" />
          </form>
          {names.length > 0 && Object.keys(w.streams).length === 0 && <p className="mt-3 text-center text-xs text-muted-foreground">Connecting… (lives allow up to 10 viewers)</p>}
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-border bg-surface p-3">
            <Cover index={beatIdx(b)} title={b.title} src={b.cover ?? null} size={44} rounded="rounded-lg" />
            <div className="min-w-0 flex-1"><p className="truncate font-display text-sm font-bold">{b.title}</p><p className="truncate text-xs text-muted-foreground">{b.producer} · {b.bpm} BPM</p></div>
            <Wave playing={!!w.beat?.playing} bars={10} />
          </div>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><Headphones className="h-3.5 w-3.5" />Tap the screen if you can't hear anything</p>
        </div>
      )}
    </Screen>
  );
}
