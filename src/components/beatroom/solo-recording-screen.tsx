import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Headphones, Loader2, Pause, Play, RotateCcw, SlidersHorizontal, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { takeWords } from "@/data/freestyleWords";
import { BEATS } from "./data";
import { durationLabel, type SoloCaptureResult } from "./solo-audio";
import { buildSoloTake, reviewPreroll, reviewSchedule } from "./solo-take";
import { elapsedLabel, musicalPosition } from "./solo-record-clock";
import { useSoloRecord } from "./solo-record-state";
import { SoloInputMeter } from "./solo-input-meter";
import { useStore } from "./store";
import { Avatar, Chip, Modal, Sheet } from "./ui";

export function SoloRecordingScreen() {
  const s = useStore();
  const { engine, settings, setTake, error, setError, lifecycle } = useSoloRecord();
  const beat = BEATS.find((b) => b.id === settings.beatId);
  const [words, setWords] = useState(() => takeWords(settings.bars));
  const readPosition = () => {
    const session = engine.session;
    return session ? musicalPosition(engine.now, session.startAt, session.bpm, session.bars, session.countInAt) : null;
  };
  const [position, setPosition] = useState(readPosition);
  const [confirm, setConfirm] = useState<"discard" | "retake" | null>(null);
  const [mixOpen, setMixOpen] = useState(false);
  const [mix, setMix] = useState({ beat: 1, voice: 0, mic: 1 });
  const finished = useRef(false), starting = useRef(false);
  const mounted = useRef(true);
  const [preparing, setPreparing] = useState(false);
  // Manual Stop and automatic end share this one-shot path.
  const finish = async () => {
    if (finished.current || starting.current || !beat || !engine.session) return;
    finished.current = true; setPreparing(true);
    const session = engine.session;
    if (engine.monitorGain) engine.monitorGain.gain.value = 0;
    let capture: Partial<SoloCaptureResult> | null = null, failure: string | null = null;
    try { capture = await engine.finishCapture(); }
    catch (e) { failure = e instanceof Error ? e.message : "Recording failed."; capture = (e as { result?: SoloCaptureResult }).result ?? null; }
    engine.releaseMic();
    if (!mounted.current) return;
    setTake(buildSoloTake({ session, capture, error: failure, beat: { id: beat.id, title: beat.title, audioPath: beat.audioPath ?? null }, words, gains: { mic: mix.mic, voiceMonitor: settings.headphones ? mix.voice : 0, beatMonitor: mix.beat } }));
    s.replace({ k: "solo-review" });
  };
  const finishRef = useRef(finish); finishRef.current = finish;
  useEffect(() => {
    mounted.current = true;
    setTake(null);
    return () => {
      mounted.current = false;
      const session = engine.session;
      // Effect replay reconnects synchronously; only a real exit cancels scheduled audio.
      queueMicrotask(() => {
        if (mounted.current || engine.session !== session) return;
        engine.stopTake();
        if (engine.monitorGain) engine.monitorGain.gain.value = 0;
      });
    };
  }, [engine]); // Settings are frozen for this take.
  useEffect(() => {
    if (!beat) return;
    let frame = 0;
    const tick = () => {
      const session = engine.session;
      if (session && !finished.current) {
        const next = musicalPosition(engine.now, session.startAt, session.bpm, session.bars, session.countInAt);
        setPosition(next);
        if (next.ended) { void finishRef.current(); return; }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [engine, beat, settings.bars]);
  const restart = async () => {
    if (starting.current || !beat || finished.current) return;
    starting.current = true; setConfirm(null); setError(null);
    engine.stopTake(); setPosition(null);
    try {
      await engine.resume();
      if (!mounted.current) return;
      engine.beginTake(beat.bpm, settings, true); setPosition(readPosition()); setWords(takeWords(settings.bars)); setTake(null); finished.current = false;
    } catch (e) { setError(e instanceof Error ? e.message : "Audio couldn't restart."); }
    finally { starting.current = false; }
  };
  const changeMix = (key: keyof typeof mix, value: number) => {
    const next = { ...mix, [key]: value }; setMix(next); engine.setMix(next, settings.headphones);
  };
  const producer = beat ? s.real(beat.producer.replace(/^@/, ""))?.profile : null;
  return <section data-solo-recording className="absolute inset-0 z-20 overflow-y-auto overscroll-contain bg-background safe-top safe-bottom">
    <div className="mx-auto flex min-h-full w-full max-w-xl flex-col px-6 md:px-10">
      <header className="flex min-h-12 items-center justify-between gap-3">
        <Button variant="secondary" size="icon" className="h-11 w-11 rounded-full" aria-label="Close take" onClick={() => setConfirm("discard")}><X /></Button>
        {settings.headphones && <span className="flex items-center gap-1.5 rounded-full bg-surface px-3 py-2 text-xs text-muted-foreground"><Headphones className="h-3.5 w-3.5" />Headphones on</span>}
      </header>
      <div className="mt-6 text-center">
        <h1 className="break-words font-display text-2xl font-bold uppercase leading-tight">{beat?.title ?? "Beat unavailable"}</h1>
        {beat && <div className="mt-3 flex min-w-0 items-center justify-center gap-2"><Avatar name={beat.producer} size={24} photo={producer?.avatar_url ?? null} /><span className="break-all text-sm text-muted-foreground">@{beat.producer.replace(/^@/, "")}</span></div>}
        <div className="mt-3 flex flex-wrap justify-center gap-2"><Chip>{beat?.bpm} BPM</Chip><Chip>{settings.bars} bars</Chip>{beat?.key && <Chip>{beat.key}</Chip>}</div>
      </div>
      <div className="mt-6 flex justify-center"><span role="status" className="flex h-9 items-center gap-2 rounded-full bg-primary/15 px-4 text-xs font-bold text-primary tabular-nums"><span className="h-2 w-2 rounded-full bg-primary" />{!position ? "Audio not started" : position.countingIn ? "GET READY" : lifecycle !== "running" ? "Audio paused" : `REC ${elapsedLabel(position.elapsed)} / ${durationLabel(position.duration)}`}</span></div>
      <div className="flex flex-1 flex-col items-center justify-center py-6">
        <div aria-label="Current bar" className="flex min-h-24 items-baseline justify-center gap-3 tabular-nums"><span className="font-display text-7xl font-bold md:text-8xl">{!position ? "—" : position.countingIn ? position.beat < 0 ? "—" : position.beat + 1 : position.bar}</span>{position && !position.countingIn && <span className="text-lg text-muted-foreground">/ {settings.bars} bars</span>}</div>
        <div aria-label="Musical beats" className="mt-4 flex h-6 items-center gap-3">{[0, 1, 2, 3].map((i) => <span key={i} aria-label={`Beat ${i + 1}${i === position?.beat ? ", current" : ""}`} className={`${i === 0 ? "h-4 w-4" : "h-3 w-3"} rounded-full border ${i === position?.beat ? "border-primary bg-primary" : i < (position?.beat ?? -1) ? "border-foreground bg-foreground" : "border-muted-foreground/50"}`} />)}</div>
        {settings.words && position && <div className="mt-8 min-h-20 text-center"><p className="text-xs text-muted-foreground">{position.countingIn ? "Word for bars 1–4" : `Word for bars ${position.wordGroup * 4 + 1}–${Math.min(settings.bars, position.wordGroup * 4 + 4)}`}</p><p key={words[position.wordGroup]} className="mt-2 break-words font-display text-3xl font-bold motion-safe:animate-fade-up">{words[position.wordGroup]}</p></div>}
      </div>
      {error && <div role="alert" className="mb-4 text-center text-sm text-primary">{error}</div>}
      {lifecycle === "suspended" && <Button variant="outline" className="mb-4 h-11" onClick={() => void engine.resume().catch((e: unknown) => setError(e instanceof Error ? e.message : "Audio couldn't resume."))}>Resume audio</Button>}
      <div aria-label="Waveform area" className="grid h-[100px] shrink-0 grid-rows-2 rounded-lg border border-border bg-surface px-4 text-xs text-muted-foreground"><div className="flex items-center border-b border-border">Beat</div><div className="flex items-center">Your voice</div></div>
      <SoloInputMeter engine={engine} />
      <footer className="mt-6 grid grid-cols-3 items-center gap-4 pb-2">
        <div className="flex flex-col items-center gap-2"><Button variant="secondary" size="icon" aria-label="Retake" className="h-14 w-14 rounded-full" onClick={() => !position || position.countingIn ? void restart() : setConfirm("retake")}><RotateCcw className="h-5 w-5" /></Button><span className="text-xs text-muted-foreground">Retake</span></div>
        <div className="flex flex-col items-center gap-2"><Button size="icon" aria-label="Stop take" className="h-20 w-20 rounded-full text-primary-foreground" disabled={preparing} onClick={() => void finish()}><Square className="h-7 w-7" fill="currentColor" /></Button><span className="text-xs text-muted-foreground">Stop</span></div>
        <div className="flex flex-col items-center gap-2"><Button variant="secondary" size="icon" aria-label="Headphone Mix" className="h-14 w-14 rounded-full" onClick={() => setMixOpen(true)}><SlidersHorizontal className="h-5 w-5" /></Button><span className="text-xs text-muted-foreground">Mix</span></div>
      </footer>
    </div>
    {preparing && <div role="status" aria-live="polite" className="absolute inset-0 z-30 grid place-items-center bg-background/80"><p className="flex items-center gap-2 text-sm font-semibold"><Loader2 className="h-4 w-4 animate-spin" />Preparing take…</p></div>}
    {confirm && !preparing && <Modal onClose={() => setConfirm(null)}><div role="dialog" aria-modal="true" aria-label="Discard this take?"><h2 className="font-display text-xl font-bold">Discard this take?</h2><div className="mt-6 grid grid-cols-2 gap-3"><Button variant="secondary" className="h-12" onClick={() => setConfirm(null)}>Cancel</Button><Button className="h-12" onClick={() => { if (confirm === "retake") void restart(); else { engine.stopTake(); setTake(null); s.pop(); } }}>Discard</Button></div></div></Modal>}
    {mixOpen && <Sheet title="Headphone Mix" onClose={() => setMixOpen(false)}><div role="dialog" aria-label="Headphone Mix" className="space-y-4">{([{ key: "beat", label: "Beat volume", max: 1 }, { key: "voice", label: "Hear your voice", max: 1 }, { key: "mic", label: "Mic gain", max: 2 }] as const).map((row) => <div key={row.key}><div className="flex items-center justify-between gap-2 text-sm"><span>{row.label}</span><span className="text-xs tabular-nums text-muted-foreground">{Math.round(mix[row.key] * 100)}%</span></div><Slider aria-label={row.label} className="h-11" min={0} max={row.max} step={.01} value={[mix[row.key]]} disabled={row.key === "voice" && !settings.headphones} onValueChange={(v) => changeMix(row.key, v[0] ?? 0)} /></div>)}<Button className="h-12 w-full rounded-full" onClick={() => setMixOpen(false)}>Done</Button></div></Sheet>}
  </section>;
}

/** Review status only: the player, waveform and Save arrive in later steps. */
export function SoloReviewScreen() {
  const s = useStore();
  const { engine, take, setTake } = useSoloRecord();
  const beat = take ? BEATS.find((b) => b.id === take.beat.id) : undefined;
  const ready = take?.status === "ready" && !!take.audio;
  const length = take?.musicalDuration ?? 0;
  const [load, setLoad] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const origin = useRef<number | null>(null), posRef = useRef(0), lock = useRef(false), meta = useRef({ preroll: 0, beatLength: 0 });
  const takeId = take?.id ?? null;
  useEffect(() => {
    if (!take || !ready || !beat) { setLoad("error"); setLoadError(take?.error ?? (beat ? "No take was recorded." : "The beat for this take is unavailable.")); return; }
    let live = true; setLoad("loading"); setLoadError(null);
    engine.prepareReview(take.id, take.audio!.blob, beat).then((r) => {
      if (!live) return; meta.current = { preroll: reviewPreroll(take).value, beatLength: r.beatDuration }; setLoad("ready");
    }).catch((e: unknown) => { if (live) { setLoad("error"); setLoadError(e instanceof Error ? e.message : "The take couldn't be loaded."); } });
    return () => { live = false; };
  }, [takeId, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => engine.stopReview(), [engine]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      if (origin.current === null) return;
      const t = Math.min(length, Math.max(0, engine.now - origin.current));
      posRef.current = t; setPos(t);
      if (t >= length) { engine.stopReview(); origin.current = null; setPlaying(false); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, engine, length]);
  const startAt = (from: number) => {
    if (!takeId) return;
    const plan = reviewSchedule({ from, length, preroll: meta.current.preroll, beatLength: meta.current.beatLength });
    if (plan.remaining <= 0) return;
    origin.current = engine.playReview(takeId, plan); posRef.current = plan.from; setPos(plan.from); setPlaying(true);
  };
  const toggle = async () => {
    if (lock.current || load !== "ready") return; lock.current = true;
    try {
      if (playing) { const t = posRef.current; engine.stopReview(); origin.current = null; setPlaying(false); setPos(t); return; }
      await engine.resume();
      startAt(posRef.current >= length - .05 ? 0 : posRef.current);
    } catch (e) { setLoad("error"); setLoadError(e instanceof Error ? e.message : "Playback couldn't start."); }
    finally { lock.current = false; }
  };
  const seek = (value: number) => {
    const t = Math.max(0, Math.min(length, value)); posRef.current = t; setPos(t);
    if (playing && !lock.current) { try { startAt(t); } catch { engine.stopReview(); setPlaying(false); } }
  };
  const leave = () => { engine.discardReview(); origin.current = null; setTake(null); s.pop(); };
  const askLeave = () => ready ? setConfirm(true) : leave();
  return <section data-solo-review className="absolute inset-0 z-20 overflow-y-auto overscroll-contain bg-background safe-top safe-bottom">
    <div className="mx-auto flex min-h-full w-full max-w-xl flex-col px-6 md:px-10">
      <header className="relative flex min-h-12 items-center justify-center">
        <Button variant="secondary" size="icon" className="absolute left-0 h-11 w-11 rounded-full" aria-label="Back" onClick={askLeave}><ChevronLeft /></Button>
        <h1 className="font-display text-xl font-bold">Review</h1>
      </header>
      <div className="mt-8 text-center">
        <p className="break-words font-display text-2xl font-bold uppercase leading-tight">{take?.beat.title ?? "Beat unavailable"}</p>
        {beat && <p className="mt-2 break-all text-sm text-muted-foreground">@{beat.producer.replace(/^@/, "")}</p>}
        <div className="mt-3 flex flex-wrap justify-center gap-2">{take && <Chip>{take.bpm} BPM</Chip>}{take && <Chip>{take.bars} bars</Chip>}{beat?.key && <Chip>{beat.key}</Chip>}</div>
      </div>
      <div className="flex flex-1 flex-col justify-center py-10">
        {load === "error" ? <div role="alert" className="rounded-xl border border-primary/40 bg-primary/10 p-4 text-center"><p className="text-sm">{loadError} Nothing was saved.</p>{ready && <Button variant="ghost" className="mt-2 h-11 text-primary" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>}</div> : <>
          <Slider aria-label="Playback position" min={0} max={Math.max(.01, length)} step={.01} value={[pos]} disabled={load !== "ready"} onValueChange={([v]) => seek(v ?? 0)} />
          <div className="mt-6 grid grid-cols-3 items-center">
            <span className="text-sm tabular-nums text-muted-foreground">{elapsedLabel(pos)}</span>
            <div className="flex justify-center"><Button size="icon" aria-label={playing ? "Pause" : "Play"} disabled={load !== "ready"} onClick={() => void toggle()} className="h-20 w-20 rounded-full bg-foreground text-background hover:bg-foreground/90">{load === "loading" ? <Loader2 className="h-7 w-7 animate-spin" /> : playing ? <Pause className="h-8 w-8" fill="currentColor" /> : <Play className="ml-1 h-8 w-8" fill="currentColor" />}</Button></div>
            <span className="text-right text-sm tabular-nums text-muted-foreground">{elapsedLabel(length)}</span>
          </div>
          <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">Kept in this session only — not saved to your library yet.</p>
        </>}
      </div>
      <footer className="pb-6"><Button variant="secondary" className="h-14 w-full rounded-full" onClick={askLeave}><RotateCcw className="h-4 w-4" /> Retake</Button></footer>
    </div>
    {confirm && <Modal onClose={() => setConfirm(false)}><div role="dialog" aria-modal="true" aria-label="Discard this take?"><h2 className="font-display text-xl font-bold">Discard this take?</h2><div className="mt-6 grid grid-cols-2 gap-3"><Button variant="secondary" className="h-12" onClick={() => setConfirm(false)}>Cancel</Button><Button className="h-12" onClick={leave}>Discard</Button></div></div></Modal>}
  </section>;
}
