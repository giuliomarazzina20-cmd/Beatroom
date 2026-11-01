import { useEffect, useRef, useState } from "react";
import { Check, Circle, Headphones, Loader2, Mic, Search, Timer, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BEATS, type Beat } from "./data";
import { useStore } from "./store";
import { BeatRow, Chip, Cover, Modal, Sheet, beatIdx } from "./ui";
import { durationLabel, recordingDuration, timingAdjustment, validTempo } from "./solo-audio";
import { useSoloRecord } from "./solo-record-state";

function errorText(e: unknown) {
  if (e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "PermissionDeniedError")) return "Microphone access is blocked. Allow microphone access in your browser or phone settings, then tap Try again.";
  if (e instanceof DOMException && e.name === "NotFoundError") return "No microphone found. Connect a microphone and tap Try again.";
  if (e instanceof DOMException && e.name === "NotReadableError") return "Your microphone is busy. Close other apps using it, then tap Try again.";
  return e instanceof Error ? e.message : "Audio couldn't start. Try again.";
}

function MicMeter({ active }: { active: boolean }) {
  const { engine } = useSoloRecord();
  const [level, setLevel] = useState({ db: -60, clipping: false });
  useEffect(() => {
    if (!active) return;
    let smoothed = -60;
    const timer = setInterval(() => {
      const value = engine.meter();
      smoothed += (value.db - smoothed) * (value.db > smoothed ? .6 : .2);
      setLevel({ db: Math.round(smoothed), clipping: value.clipping });
    }, 70);
    return () => clearInterval(timer);
  }, [engine, active]);
  const n = Math.round((level.db + 60) / 60 * 16);
  return <div className="mt-2 flex items-center gap-3">
    <div role="meter" aria-label="Microphone level" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={level.db} className="flex h-3 min-w-0 flex-1 gap-0.5">
      {Array.from({ length: 16 }, (_, i) => <span key={i} className={`h-full min-w-0 flex-1 rounded-sm ${i < n ? level.clipping ? "bg-primary" : "bg-foreground" : "bg-surface-2"}`} />)}
    </div>
    <span className={`w-20 shrink-0 text-right text-xs tabular-nums ${level.clipping ? "text-primary" : "text-muted-foreground"}`}>{level.db} dBFS</span>
  </div>;
}

function Calibration({ bpm, onClose }: { bpm: number; onClose: () => void }) {
  const { engine, update, setError } = useSoloRecord();
  const [state, setState] = useState<"ready" | "playing" | "done">("ready");
  const [progress, setProgress] = useState(0);
  const clicks = useRef<number[]>([]), taps = useRef<number[]>([]);
  const lock = useRef(false);
  const open = useRef(true);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { open.current = true; return () => { open.current = false; if (finishTimer.current) clearTimeout(finishTimer.current); engine.stopClicks(); }; }, [engine]);
  useEffect(() => {
    if (state !== "playing") return;
    const timer = setInterval(() => setProgress(clicks.current.filter((at) => at <= engine.now).length), 40);
    return () => clearInterval(timer);
  }, [engine, state]);
  const start = async () => {
    if (lock.current) return; lock.current = true;
    try {
      await engine.resume(); if (!open.current) return; taps.current = []; clicks.current = engine.metronome(bpm, 8); setState("playing");
      const last = clicks.current.at(-1) ?? engine.now;
      finishTimer.current = setTimeout(() => {
        try { update({ calibrationMs: timingAdjustment(taps.current, clicks.current) }); setState("done"); }
        catch (e) { setError(errorText(e)); onClose(); }
        lock.current = false;
      }, (last - engine.now + .55) * 1000);
    } catch (e) { lock.current = false; setError(errorText(e)); onClose(); }
  };
  const tap = () => {
    const now = engine.now;
    const index = clicks.current.findIndex((at, i) => Math.abs(now - at) < .5 && !taps.current[i]);
    if (index >= 0) { taps.current[index] = now; setProgress((n) => n); }
  };
  return <Modal onClose={onClose}><div role="dialog" aria-modal="true" aria-label="Sync your timing">
    <div className="flex items-center justify-between"><h2 className="font-display text-xl font-bold">Sync your timing</h2><Button variant="ghost" size="icon" className="h-11 w-11 rounded-full" onClick={onClose} aria-label="Close calibration"><X /></Button></div>
    <p className="mt-3 text-sm text-muted-foreground">Tap along with eight clicks. This is an approximate timing adjustment, not a measurement of microphone delay.</p>
    <div className="my-6 flex justify-center gap-2">{Array.from({ length: 8 }, (_, i) => <span key={i} className={`h-3 w-3 rounded-full ${i < progress ? "bg-primary" : "bg-surface-2"}`} />)}</div>
    {state === "ready" && <Button className="h-14 w-full rounded-full" onClick={() => void start()}>Begin calibration</Button>}
    {state === "playing" && <Button className="h-24 w-full rounded-2xl text-xl" onPointerDown={tap} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(); } }}>Tap <span className="tabular-nums text-sm">{progress}/8</span></Button>}
    {state === "done" && <Button className="h-14 w-full rounded-full" onClick={onClose}><Check /> Synced</Button>}
  </div></Modal>;
}

export function RecScreen({ active = true }: { active?: boolean }) {
  const s = useStore();
  const { engine, settings, update, lifecycle, error, setError } = useSoloRecord();
  const [picker, setPicker] = useState(false), [calibration, setCalibration] = useState(false);
  const [source, setSource] = useState<"saved" | "explore">("saved");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false), [micBusy, setMicBusy] = useState(false);
  const starting = useRef(false), testing = useRef(false);
  const pickerRef = useRef(picker); pickerRef.current = picker;
  const previewJob = useRef(0);
  const mounted = useRef(true), activeRef = useRef(active); activeRef.current = active;
  const beat = BEATS.find((b) => b.id === settings.beatId) ?? null;
  useEffect(() => {
    if (!settings.beatId) { const first = BEATS.find((b) => s.saved.has(b.id)); if (first) update({ beatId: first.id }); }
  }, [settings.beatId, s.saved]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (!active) { setPicker(false); setCalibration(false); } }, [active]);
  const testMic = async (headphones = settings.headphones) => {
    if (testing.current) return; testing.current = true; setMicBusy(true); setError(null);
    try { await engine.resume(); await engine.enableMic(headphones); }
    catch (e) { if (activeRef.current) setError(errorText(e)); }
    finally { testing.current = false; if (mounted.current) setMicBusy(false); }
  };
  const start = async () => {
    if (starting.current) return;
    if (!beat) { setError("Choose a beat before starting."); setPicker(true); return; }
    if (!validTempo(beat.bpm)) { setError("This beat needs a valid BPM. Choose another beat."); return; }
    starting.current = true; setBusy(true); setError(null);
    try {
      // Resume before any asynchronous fetch or permission prompt (Safari user activation).
      previewJob.current++; engine.stopPlayback(); engine.stopClicks();
      await engine.resume(); await engine.enableMic(settings.headphones); await engine.loadBeat(beat); await engine.enableCamera(settings.mode === "video");
      if (!mounted.current || !activeRef.current) return;
      await engine.resume();
      if (!mounted.current || !activeRef.current) return;
      engine.beginTake(beat.bpm, settings, true); s.push({ k: "solo-recording" });
    } catch (e) { engine.stopTake(); engine.releaseCamera(); if (activeRef.current) setError(errorText(e)); }
    finally { starting.current = false; if (mounted.current) setBusy(false); }
  };
  const selectBeat = (b: Beat) => { engine.stopPlayback(); update({ beatId: b.id }); setError(null); setPicker(false); };
  const preview = async (b: Beat) => {
    const job = ++previewJob.current;
    try { await engine.resume(); await engine.loadBeat(b); if (activeRef.current && pickerRef.current && job === previewJob.current) engine.playAt(engine.now + .05, 20); }
    catch (e) { if (activeRef.current) setError(errorText(e)); }
  };
  const list = BEATS.filter((b) => (source === "explore" || s.saved.has(b.id)) && `${b.title} ${b.producer} ${b.genre}`.toLowerCase().includes(query.toLowerCase()));
  return <div data-solo-ready className="mx-auto max-w-xl px-5 pb-6 animate-fade-up md:px-8 lg:pt-4">
    <header className="flex items-center justify-between py-2"><h1 className="font-display text-3xl font-bold tracking-normal">Record</h1><Button variant="secondary" size="icon" className="h-11 w-11 rounded-full bg-surface" aria-label="Close recording flow" onClick={() => s.goTab("home")}><X /></Button></header>
    <div className="mt-5 flex items-center gap-3 rounded-2xl border border-border bg-surface p-4">
      {beat ? <Cover index={beatIdx(beat)} title={beat.title} src={beat.cover ?? null} size={56} /> : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-surface-2"><Mic className="h-6 w-6 text-muted-foreground" /></span>}
      <div className="min-w-0 flex-1"><p className="break-words font-display text-base font-bold uppercase leading-tight">{beat?.title ?? "Choose a beat"}</p>{beat && <div className="mt-2 flex flex-wrap items-center gap-2"><span className="text-xs text-muted-foreground">{beat.producer.startsWith("@") ? beat.producer : `@${beat.producer}`}</span><span className="tabular-nums"><Chip>{validTempo(beat.bpm) ? `${beat.bpm} BPM` : "BPM unavailable"}</Chip></span></div>}</div>
      <Button variant="ghost" className="h-11 shrink-0 px-2 text-primary" onClick={() => setPicker(true)}>{beat ? "Change" : "Choose"}</Button>
    </div>
    <div role="group" aria-label="Recording mode" className="mt-5 grid grid-cols-2 gap-2">{(["audio", "video"] as const).map((mode) => <Button key={mode} variant={settings.mode === mode ? "default" : "secondary"} aria-pressed={settings.mode === mode} disabled={busy} className="h-12 rounded-xl" onClick={() => update({ mode })}>{mode === "video" ? <Video className="h-4 w-4" /> : <Mic className="h-4 w-4" />}{mode === "video" ? "With camera" : "Audio only"}</Button>)}</div>
    <section className="mt-6"><h2 className="mb-2 font-sans text-sm font-medium text-muted-foreground">Length</h2>
      <div role="group" aria-label="Recording length" className="grid grid-cols-4 rounded-2xl border border-border bg-surface p-1.5">
        {(["full", 8, 16, 32] as const).map((bars) => <Button key={bars} variant="ghost" aria-pressed={settings.bars === bars} onClick={() => update({ bars })} className={`h-16 flex-col gap-1 rounded-xl px-1 ${settings.bars === bars ? "bg-foreground text-background hover:bg-foreground" : "text-foreground"}`}><span className="font-semibold tabular-nums">{bars === "full" ? "Full beat" : `${bars} bars`}</span><span className={`text-xs tabular-nums ${settings.bars === bars ? "text-background/65" : "text-muted-foreground"}`}>{durationLabel(beat ? bars === "full" ? engine.bufferId === beat.id ? engine.buffer?.duration ?? null : beat.duration.split(":").reduce((n, part) => n * 60 + Number(part), 0) : recordingDuration(bars, beat.bpm) : null)}</span></Button>)}
      </div>
    </section>
    <div className="mt-5 divide-y divide-border rounded-2xl border border-border bg-surface">
      {[{ key: "countIn" as const, title: "Count-in", text: "One bar of clicks before you start" }, { key: "words" as const, title: "Word prompts", text: "A new word to fit in every 4 bars" }].map((row) => <div key={row.key} className="flex min-h-20 items-center gap-3 px-4 py-3"><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{row.title}</span><span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{row.text}</span></span><Button variant="ghost" role="switch" aria-label={row.title} aria-checked={settings[row.key]} onClick={() => update({ [row.key]: !settings[row.key] })} className="h-11 w-14 shrink-0 rounded-full px-0 hover:bg-transparent"><span className={`relative h-7 w-12 rounded-full transition-colors ${settings[row.key] ? "bg-primary" : "bg-surface-2"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-foreground transition-transform ${settings[row.key] ? "translate-x-1 left-5" : "left-1"}`} /></span></Button></div>)}
    </div>
    <section aria-label="Audio checks" className="mt-5 divide-y divide-border rounded-2xl border border-border bg-surface">
      <div className="px-4 py-4"><div className="flex items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2"><Headphones className="h-5 w-5" /></span><span className="min-w-0 flex-1 text-sm font-semibold">Are you using headphones?</span></div>
        <div role="group" aria-label="Are you using headphones?" className="mt-3 grid grid-cols-2 gap-2">
          {([{ v: true, label: "Yes, I’m using headphones" }, { v: false, label: "No, I’m not using headphones" }] as const).map((o) => <Button key={String(o.v)} variant="ghost" aria-pressed={settings.headphones === o.v} onClick={() => { if (settings.headphones !== o.v) { update({ headphones: o.v }); if (engine.mic) void testMic(o.v); } }} className={`h-12 whitespace-normal rounded-xl border px-2 text-xs font-semibold leading-tight ${settings.headphones === o.v ? "border-foreground bg-foreground text-background hover:bg-foreground" : "border-border bg-surface-2 text-foreground"}`}>{o.label}</Button>)}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{settings.headphones ? "Clean voice capture: you can balance voice and beat separately after recording." : "The mic also captures the beat from your speakers: after recording you get one simple volume control."}</p>
      </div>
      <div className="flex items-start gap-3 px-4 py-4"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2"><Mic className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="text-sm font-semibold">Say something to test your mic</p><MicMeter active={active} />{(!engine.mic || lifecycle !== "running") && <Button variant="ghost" disabled={micBusy || busy} className="mt-2 h-11 px-0 text-primary" onClick={() => void testMic()}>{micBusy ? <><Loader2 className="animate-spin" /> Connecting…</> : "Test microphone"}</Button>}</div></div>
      <div className="flex items-center gap-3 px-4 py-4"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2"><Timer className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="text-sm font-semibold">Sync your timing</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Tap along once so your voice lands on the beat</p>{settings.calibrationMs !== null && <span className="mt-1 flex items-center gap-1 text-xs text-foreground"><Check className="h-3 w-3" /> Synced</span>}</div><Button variant="outline" disabled={busy || calibration || !beat || !validTempo(beat.bpm)} className="h-11 rounded-full border-border bg-transparent px-3 text-xs" onClick={() => setCalibration(true)}>{settings.calibrationMs !== null ? "Recalibrate" : "Calibrate"}</Button></div>
    </section>
    {(error || (lifecycle === "suspended" && engine.mic)) && <div role="alert" className="mt-4 rounded-xl border border-primary/40 bg-primary/10 p-3"><p className="text-sm">{error ?? "Audio is paused. Tap Try again to resume."}</p><Button variant="ghost" disabled={micBusy || busy} className="mt-1 h-11 px-0 text-primary" onClick={() => void testMic()}>Try again</Button></div>}
    <Button disabled={busy || micBusy || !beat || !validTempo(beat.bpm)} onClick={() => void start()} className="mt-7 h-14 w-full rounded-full font-display text-base font-bold">{busy ? <><Loader2 className="animate-spin" /> Preparing…</> : <><Circle className="h-3 w-3" fill="currentColor" /> Start recording</>}</Button>
    <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">{settings.countIn ? "Recording starts after a one-bar count-in" : "Recording starts on the next downbeat"}</p>
    {picker && active && <Sheet title="Choose a beat" onClose={() => { engine.stopPlayback(); setPicker(false); }}><div role="dialog" aria-label="Choose a beat"><div className="mb-3 grid grid-cols-2 rounded-full bg-surface-2 p-1">{(["saved", "explore"] as const).map((v) => <Button key={v} variant="ghost" className={`h-11 rounded-full capitalize ${source === v ? "bg-foreground text-background hover:bg-foreground" : "text-muted-foreground"}`} onClick={() => setSource(v)}>{v}</Button>)}</div><label className="mb-3 flex items-center gap-2 rounded-xl bg-surface-2 px-3"><Search className="h-4 w-4 text-muted-foreground" /><input aria-label="Search beats" placeholder="Search beats, producers, genres" value={query} onChange={(e) => setQuery(e.target.value)} className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none" /></label><div className="space-y-2">{list.map((b) => <div key={b.id}><BeatRow b={b} pill selected={beat?.id === b.id} noProducerLink onSelect={() => selectBeat(b)} onPreview={() => void preview(b)} /><Button variant="ghost" className="h-11 w-full whitespace-normal text-xs text-primary" onClick={() => selectBeat(b)}>Select {b.title.toUpperCase()}</Button></div>)}{!list.length && <p className="py-6 text-center text-sm text-muted-foreground">{source === "saved" ? "No saved beats. Try Explore." : "No beats found."}</p>}</div></div></Sheet>}
    {calibration && active && beat && validTempo(beat.bpm) && <Calibration bpm={beat.bpm} onClose={() => setCalibration(false)} />}
  </div>;
}

