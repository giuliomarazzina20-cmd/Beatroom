import { useEffect, useRef, useState } from "react";
import { Headphones, Loader2, RotateCcw, SlidersHorizontal, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { takeWords } from "@/data/freestyleWords";
import { BEATS } from "./data";
import { durationLabel, type SoloCaptureResult } from "./solo-audio";
import { buildSoloTake } from "./solo-take";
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
export function SoloReviewPlaceholder() {
  const s = useStore();
  const { take, setTake } = useSoloRecord();
  const [confirm, setConfirm] = useState(false);
  const ready = take?.status === "ready";
  const leave = () => { setTake(null); s.pop(); };
  return <section className="absolute inset-0 z-20 overflow-y-auto bg-background safe-top safe-bottom"><div className="mx-auto max-w-xl px-6 py-8"><h1 className="font-display text-3xl font-bold">Review</h1><p className="mt-4 text-sm tabular-nums text-muted-foreground">{durationLabel(take?.musicalDuration ?? 0)} · {take?.bars ?? 0} bars</p>
    {ready ? <p className="mt-4 text-sm text-muted-foreground">Your voice was recorded and is kept in this session. It isn’t saved to your library yet, and it will be lost if you leave or close the app.</p>
      : <p role="alert" className="mt-4 text-sm text-primary">{take?.error ?? "No take was recorded."} Nothing was saved.</p>}
    <Button variant="secondary" className="mt-8 h-12 w-full" onClick={() => ready ? setConfirm(true) : leave()}>Back to Ready</Button></div>
    {confirm && <Modal onClose={() => setConfirm(false)}><div role="dialog" aria-modal="true" aria-label="Discard this take?"><h2 className="font-display text-xl font-bold">Discard this take?</h2><div className="mt-6 grid grid-cols-2 gap-3"><Button variant="secondary" className="h-12" onClick={() => setConfirm(false)}>Cancel</Button><Button className="h-12" onClick={leave}>Discard</Button></div></div></Modal>}
  </section>;
}
