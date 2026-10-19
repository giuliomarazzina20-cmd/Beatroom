import { useEffect, useRef, useState } from "react";
import { Search, Video, VideoOff, Check, Square } from "lucide-react";
import { BEATS, fmt, type Beat } from "./data";
import { useStore } from "./store";
import { useCamera, useMic, CAM_MSG, camHelp } from "./camera";
import { startRecording, uploadRecording, uploadErrorMessage, type Rec } from "./recorder";
import { isDbBeat } from "./data";
import { VideoEl } from "./screens-room";
import { Cover, Wave, BeatRow, beatIdx } from "./ui";

export function RecScreen() {
  const s = useStore();
  const [phase, setPhase] = useState<"setup" | "rec" | "done">("setup");
  const [video, setVideo] = useState(false);
  const cam = useCamera(video);
  const camView = cam.stream ? <VideoEl stream={cam.stream} mirror /> : <div className="absolute inset-0 grid place-items-center p-4 text-center"><div><p className="text-sm text-muted-foreground">{cam.error ? CAM_MSG[cam.error] : "Starting camera…"}</p>{cam.error === "denied" && <p className="mt-1 text-xs text-muted-foreground">{camHelp()}</p>}{cam.error && <button onClick={cam.retry} className="press mt-2 rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold">Try again</button>}</div></div>;
  const [src, setSrc] = useState<"saved" | "explore">("saved");
  const [q, setQ] = useState("");
  const [beat, setBeat] = useState<Beat | null>(BEATS.find((b) => s.saved.has(b.id)) ?? null);
  const [t, setT] = useState(0);
  const listRef = useRef<HTMLElement>(null);
  // Real solo recording: beat + my mic mixed on this device, uploaded before it's called "saved"
  const mic = useMic(phase === "rec", false);
  const recRef = useRef<Rec | null>(null);
  const take = useRef<{ blob: Blob; mime: string; secs: number } | null>(null);
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const sid = useRef("");
  const camRef = useRef(cam.stream); camRef.current = cam.stream;
  useEffect(() => {
    if (phase !== "rec" || !mic.stream || recRef.current) return;
    void startRecording(beat && isDbBeat(beat) ? s.beatEl() : null, [mic.stream], video ? { tiles: () => [{ stream: camRef.current, name: s.me.username, mirror: cam.facing === "user" }] } : undefined).then((r) => { recRef.current = r; }).catch((e) => { s.toast(e instanceof Error ? e.message : "Recording couldn't start"); setPhase("setup"); });
  }, [phase, mic.stream]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (mic.error && phase === "rec") { s.toast(mic.error === "denied" ? "Microphone access is blocked" : "Microphone couldn't start"); setPhase("setup"); s.stop(); } }, [mic.error]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { void recRef.current?.stop(); }, []);
  const upload = async () => {
    const r = take.current;
    if (!r) { setSave("failed"); return; }
    if (!s.uid) { setSave("failed"); s.toast("Sign in to save recordings."); return; }
    setSave("saving");
    try {
      const path = await uploadRecording(s.uid, sid.current, r.blob, r.mime);
      const ok = await s.addSession({ id: sid.current, title: `Solo — ${beat?.title ?? "A cappella"}`, participants: [s.me.name], beat: beat?.id ?? "nosignal", secs: r.secs, date: "Just now", visibility: "private", audioPath: path }, { path, mime: r.mime, participantIds: [s.uid] });
      if (!ok) throw new Error("save");
      setSave("saved"); s.toast("Recording saved");
    } catch (e) { console.error("[solo rec]", e); setSave("failed"); s.toast(uploadErrorMessage(e)); }
  };
  const stopRec = async () => {
    const r = recRef.current; recRef.current = null;
    s.stop(); setPhase("done");
    take.current = (await r?.stop()) ?? null;
    if (!take.current) { setSave("failed"); s.toast("Nothing was recorded"); return; }
    sid.current = `solo${Date.now()}`;
    await upload();
  };
  useEffect(() => { if (phase !== "rec") return; const i = setInterval(() => setT((x) => x + 1), 1000); return () => clearInterval(i); }, [phase]);
  const list = src === "saved" ? BEATS.filter((b) => s.saved.has(b.id)) : BEATS.filter((b) => (b.title + b.producer + b.genre).toLowerCase().includes(q.toLowerCase()));

  if (phase === "rec" || phase === "done") {
    return (
      <div className="mx-auto flex min-h-full max-w-xl flex-col items-center px-5 animate-fade-up lg:pt-4">
        <h1 className="self-start pt-2 font-display text-3xl font-bold tracking-tight">Record</h1>
        <div className="relative mt-4 aspect-[3/4] w-full overflow-hidden rounded-3xl border border-border bg-surface">
          {video ? camView : <div className="absolute inset-0 grid place-items-center"><Wave playing={phase === "rec"} bars={30} tall={80} /></div>}
          <span className={`absolute left-3 top-3 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${phase === "rec" ? "bg-primary" : "bg-surface-2"}`}><span className={`h-2 w-2 rounded-full bg-primary-foreground ${phase === "rec" ? "animate-pulse" : ""}`} />{phase === "rec" ? "REC" : save === "saved" ? "Saved" : save === "saving" ? "Saving…" : "Not saved"} {fmt(t)}</span>
          {beat && <span className="absolute bottom-3 left-3 rounded-full bg-background/70 px-3 py-1 text-xs font-semibold backdrop-blur">{beat.title} · {beat.bpm} BPM</span>}
        </div>
        {phase === "rec" ? (
          <button onClick={() => void stopRec()}
            className="press animate-pulse-ring mt-6 grid h-20 w-20 place-items-center rounded-full bg-primary" aria-label="Stop"><Square className="h-7 w-7" fill="currentColor" /></button>
        ) : (
          <div className="mt-6 flex w-full flex-col gap-2">
            {save === "saving" && <p className="text-center text-sm text-muted-foreground">Uploading your recording…</p>}
            {save === "failed" && <div className="flex items-center gap-2 rounded-2xl border border-primary/50 bg-primary/10 p-3 text-sm"><span className="flex-1">The recording wasn't saved.</span>{take.current && <button onClick={() => void upload()} className="press rounded-full bg-primary px-4 py-2 font-semibold">Try again</button>}</div>}
            <div className="flex w-full gap-2">
            <button disabled={save === "saving"} onClick={() => s.goTab("profile", 0)} className="press flex-1 rounded-full bg-surface py-3.5 font-semibold">Listen back</button>
            <button disabled={save === "saving"} onClick={() => { setPhase("setup"); setT(0); setSave("idle"); take.current = null; }} className="press flex-1 rounded-full bg-primary py-3.5 font-semibold">New</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const cta = (cls: string) => (
    <button onClick={() => { setT(0); setSave("idle"); if (beat && isDbBeat(beat)) s.play(beat); else s.setPlaying(false); setPhase("rec"); }} className={`press glow-red w-full rounded-full bg-primary py-4 font-display text-lg font-bold ${cls}`}>Start recording</button>
  );
  const label = "mb-2 mt-6 text-xs font-semibold uppercase tracking-widest text-muted-foreground";
  return (
    <div className="px-5 animate-fade-up md:px-8 lg:pt-4">
      <h1 className="pt-2 font-display text-3xl font-bold tracking-tight">Record</h1>
      <p className="text-muted-foreground">Freestyle. Listen back. Improve.</p>
      {cta("mt-6")}
      <div className="lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-10 xl:mx-auto xl:max-w-6xl">
        <section>
          <div className="relative mt-6 hidden aspect-video overflow-hidden rounded-2xl border border-border bg-surface lg:block">
            {video ? camView : <div className="absolute inset-0 grid place-items-center"><Wave playing={false} bars={24} tall={56} /></div>}
            <span className="absolute left-3 top-3 rounded-full bg-background/70 px-2.5 py-1 text-xs font-semibold backdrop-blur">{video ? "Camera preview" : "Audio only"}</span>
          </div>
          <p className={label}>Video</p>
          <div className="grid grid-cols-2 gap-2">
            {[{ v: true, l: "Video ON", I: Video }, { v: false, l: "Video OFF", I: VideoOff }].map(({ v, l, I }) => (
              <button key={l} onClick={() => setVideo(v)} className={`press flex items-center justify-center gap-2 rounded-2xl border py-3.5 font-semibold ${video === v ? "border-purple bg-purple/15" : "border-border bg-surface"}`}><I className="h-5 w-5" />{l}</button>
            ))}
          </div>
          <p className={label}>Selected beat</p>
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3">
            {beat ? <Cover index={beatIdx(beat)} title={beat.title} size={56} /> : <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-surface-2 text-xs text-muted-foreground">—</div>}
            <div className="min-w-0 flex-1">
              <p className="truncate font-display font-bold">{beat?.title ?? "A cappella"}</p>
              <p className="truncate text-xs text-muted-foreground">{beat ? `Prod. ${beat.producer.replace("@", "")} · ${beat.bpm} BPM · ${beat.duration}` : "No beat"} · {video ? "Video" : "Audio only"}</p>
            </div>
            <button onClick={() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })} className="press shrink-0 rounded-full bg-surface-2 px-3 py-2 text-xs font-semibold">Change beat</button>
          </div>
        </section>
        <section ref={listRef} className="scroll-mt-4 lg:flex lg:max-h-[calc(100dvh-7rem)] lg:flex-col">
          <p className={label}>Beat selection</p>
          <div className="flex rounded-full bg-surface p-1 text-sm font-semibold">
            {([["saved", "Saved"], ["explore", "Explore"]] as const).map(([k, l]) => <button key={k} onClick={() => setSrc(k)} className={`flex-1 rounded-full py-2 ${src === k ? "bg-foreground text-background" : "text-muted-foreground"}`}>{l}</button>)}
          </div>
          {src === "explore" && (
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-surface px-4 py-3"><Search className="h-5 w-5 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search beats, producers, genres" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" /></div>
          )}
          <div className="mt-3 space-y-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pb-4 no-scrollbar">
            <button onClick={() => setBeat(null)} className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left ${!beat ? "border-purple" : "border-border"}`}><span className="flex-1 font-semibold">No beat (a cappella)</span>{!beat && <Check className="h-5 w-5 text-purple-light" />}</button>
            {list.map((b) => <BeatRow key={b.id} b={b} pill selected={beat?.id === b.id} onSelect={() => setBeat(b)} />)}
            {src === "saved" && list.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">No saved beats. Try “Explore”.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
