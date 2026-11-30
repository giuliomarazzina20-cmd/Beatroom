import { useEffect, useRef, useState } from "react";
import { ArrowDown, Check, Circle, Headphones, Loader2, Mic, Pause, Play, Search, SlidersHorizontal, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BEATS, type Beat } from "./data";
import { useStore } from "./store";
import { Chip, Cover, Modal, Sheet, beatIdx } from "./ui";
import { validTempo } from "./solo-audio";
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

export function RecScreen({ active = true }: { active?: boolean }) {
  const s = useStore();
  const { engine, settings, update, lifecycle, error, setError, takes, resetSession } = useSoloRecord();
  const [picker, setPicker] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const unsavedTakes = takes.filter((t) => t.status === "ready" && !t.saved);
  const [source, setSource] = useState<"saved" | "explore">("saved");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false), [micBusy, setMicBusy] = useState(false);
  const [cameraBlocked, setCameraBlocked] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Read after mount: the browser API is unavailable while the page is rendered on the server.
  const [echoSupported, setEchoSupported] = useState(true);
  useEffect(() => { setEchoSupported(!!navigator.mediaDevices?.getSupportedConstraints?.().echoCancellation); }, []);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const continuing = takes.length > 0;
  const starting = useRef(false), testing = useRef(false);
  const pickerRef = useRef(picker); pickerRef.current = picker;
  const previewJob = useRef(0);
  const mounted = useRef(true), activeRef = useRef(active); activeRef.current = active;
  const beat = BEATS.find((b) => b.id === settings.beatId) ?? null;
  const exit = () => { closePicker(); resetSession(); s.goTab("home"); };
  useEffect(() => {
    if (!settings.beatId) { const first = BEATS.find((b) => s.saved.has(b.id)); if (first) update({ beatId: first.id }); }
  }, [settings.beatId, s.saved]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const closePicker = () => { previewJob.current++; engine.stopPlayback(); setPreviewId(null); setPicker(false); };
  useEffect(() => { if (!active) { previewJob.current++; setPicker(false); setPreviewId(null); setSettingsOpen(false); } }, [active]);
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
    const snapshot = { ...settings };
    try {
      // Resume before any asynchronous fetch or permission prompt (Safari user activation).
      previewJob.current++; engine.stopPlayback(); engine.stopClicks();
      await engine.resume(); await engine.enableMic(snapshot.headphones); await engine.loadBeat(beat);
      try { await engine.enableCamera(snapshot.mode === "video"); setCameraBlocked(false); }
      catch (e) {
        if (snapshot.mode === "video" && e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "PermissionDeniedError")) {
          setCameraBlocked(true); throw new Error("Camera access is off. Allow camera access in your browser or phone settings, or record audio only.");
        }
        throw e;
      }
      if (!mounted.current || !activeRef.current) return;
      await engine.resume();
      if (!mounted.current || !activeRef.current) return;
      engine.beginTake(beat.bpm, snapshot, true); s.push({ k: "solo-recording" });
    } catch (e) { engine.stopTake(); engine.releaseCamera(); if (activeRef.current) setError(errorText(e)); }
    finally { starting.current = false; if (mounted.current) setBusy(false); }
  };
  const selectBeat = (b: Beat) => {
    closePicker(); update({ beatId: b.id }); setError(null);
  };
  const preview = async (b: Beat) => {
    const job = ++previewJob.current;
    engine.stopPlayback();
    if (previewId === b.id) { setPreviewId(null); return; }
    setPreviewId(b.id);
    try { await engine.resume(); await engine.loadBeat(b); if (activeRef.current && pickerRef.current && job === previewJob.current) engine.playAt(engine.now + .05, Math.min(20, engine.buffer?.duration ?? 20)); }
    catch (e) { if (activeRef.current && job === previewJob.current) { setPreviewId(null); setError(errorText(e)); } }
  };
  const list = BEATS.filter((b) => (source === "explore" || s.saved.has(b.id)) && `${b.title} ${b.producer} ${b.genre}`.toLowerCase().includes(query.toLowerCase()));
  return <div data-solo-ready className="mx-auto max-w-xl px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] animate-fade-up md:px-8 lg:pt-4">
    <header className="flex items-center justify-between py-2"><h1 className="font-display text-3xl font-bold tracking-normal">Record</h1><Button disabled={busy || micBusy} variant="secondary" size="icon" className="h-11 w-11 rounded-full bg-surface" aria-label="Close recording flow" onClick={() => { if (unsavedTakes.length) setConfirmExit(true); else exit(); }}><X /></Button></header>
    {continuing && <Button variant="secondary" disabled={busy || micBusy} onClick={() => s.push({ k: "solo-session" })} className="mt-3 h-auto min-h-12 w-full justify-between whitespace-normal text-left"><span>{takes.length} {takes.length === 1 ? "freestyle" : "freestyles"} in this session</span><span className="text-xs">Review session</span></Button>}
    {continuing && <Button variant="outline" disabled={busy || micBusy} className="mt-5 h-14 w-full" onClick={() => setPicker(true)}><Search className="h-5 w-5" />Choose next beat</Button>}
    <div className="mt-5 flex items-center gap-3 rounded-2xl border border-border bg-surface p-4">
      {beat ? <Cover index={beatIdx(beat)} title={beat.title} src={beat.cover ?? null} size={56} /> : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-surface-2"><Mic className="h-6 w-6 text-muted-foreground" /></span>}
      <div className="min-w-0 flex-1"><p className="break-words font-display text-base font-bold uppercase leading-tight">{beat?.title ?? "Choose a beat"}</p>{beat && <div className="mt-2 flex flex-wrap items-center gap-2"><span className="text-xs text-muted-foreground">{beat.producer.startsWith("@") ? beat.producer : `@${beat.producer}`}</span><span className="tabular-nums"><Chip>{validTempo(beat.bpm) ? `${beat.bpm} BPM` : "BPM unavailable"}</Chip></span><span className="text-xs tabular-nums text-muted-foreground">{beat.duration}</span></div>}</div>
      <Button variant="ghost" disabled={busy || micBusy} className="h-11 shrink-0 px-2" onClick={() => setPicker(true)}>{beat ? "Change" : "Choose"}</Button>
    </div>
    {continuing && <Button variant="ghost" aria-expanded={settingsOpen} className="mt-3 h-11" disabled={busy || micBusy} onClick={() => setSettingsOpen((v) => !v)}><SlidersHorizontal className="h-4 w-4" />Recording settings</Button>}
    {(!continuing || settingsOpen) && <>
    <div role="group" aria-label="Recording mode" className="mt-5 grid grid-cols-2 gap-2">{(["audio", "video"] as const).map((mode) => <Button key={mode} variant={settings.mode === mode ? "default" : "secondary"} aria-pressed={settings.mode === mode} disabled={busy} className="h-12 rounded-xl" onClick={() => update({ mode })}>{mode === "video" ? <Video className="h-4 w-4" /> : <Mic className="h-4 w-4" />}{mode === "video" ? "With camera" : "Audio only"}</Button>)}</div>
    <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><ArrowDown className="h-4 w-4 shrink-0" />Scroll down to start recording</p>
    <div className="mt-5 divide-y divide-border rounded-2xl border border-border bg-surface">
      {[{ key: "countIn" as const, title: "Count-in", text: "One bar of clicks before you start" }, { key: "words" as const, title: "Word prompts", text: "A new word to fit in every 4 bars" }].map((row) => <div key={row.key} className="flex min-h-20 items-center gap-3 px-4 py-3"><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{row.title}</span><span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{row.text}</span></span><Button variant="ghost" role="switch" aria-label={row.title} aria-checked={settings[row.key]} onClick={() => update({ [row.key]: !settings[row.key] })} className="h-11 w-14 shrink-0 rounded-full px-0 hover:bg-transparent"><span className={`relative h-7 w-12 rounded-full transition-colors ${settings[row.key] ? "bg-primary" : "bg-surface-2"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-foreground transition-transform ${settings[row.key] ? "translate-x-1 left-5" : "left-1"}`} /></span></Button></div>)}
    </div>
    <section aria-label="Audio checks" className="mt-5 divide-y divide-border rounded-2xl border border-border bg-surface">
      <div className="px-4 py-4"><div className="flex items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2"><Headphones className="h-5 w-5" /></span><span className="min-w-0 flex-1 text-sm font-semibold">How are you listening?</span></div>
        <div role="group" aria-label="How are you listening?" className="mt-3 grid grid-cols-2 gap-2">
          {([{ v: true, label: "Headphones" }, { v: false, label: "Phone speaker" }] as const).map((o) => <Button key={String(o.v)} variant="ghost" disabled={busy || micBusy} aria-pressed={settings.headphones === o.v} onClick={() => { if (settings.headphones !== o.v) { update({ headphones: o.v }); if (engine.mic) void testMic(o.v); } }} className={`h-12 whitespace-normal rounded-xl border px-2 text-xs font-semibold leading-tight ${settings.headphones === o.v ? "border-foreground bg-foreground text-background hover:bg-foreground" : "border-border bg-surface-2 text-foreground"}`}>{o.label}</Button>)}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{settings.headphones ? "Microphone and beat are recorded separately. Device processing may vary." : "The beat plays through your speaker while only your microphone is recorded. The original beat is added back in Review."}</p>
        {!settings.headphones && (!echoSupported || engine.echoCancelled === false) && <p role="note" className="mt-2 text-xs font-semibold leading-relaxed text-foreground">Headphones give you a cleaner recording</p>}
      </div>
      <div className="flex items-start gap-3 px-4 py-4"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2"><Mic className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="text-sm font-semibold">Say something to test your mic</p><MicMeter active={active} />{(!engine.mic || lifecycle !== "running") && <Button variant="ghost" disabled={micBusy || busy} className="mt-2 h-11 px-0 text-primary" onClick={() => void testMic()}>{micBusy ? <><Loader2 className="animate-spin" /> Connecting…</> : "Test microphone"}</Button>}</div></div>

    </section>
    </>}
    {(error || (lifecycle === "suspended" && engine.mic)) && <div role="alert" className="mt-4 rounded-xl border border-primary/40 bg-primary/10 p-3"><p className="text-sm">{error ?? "Audio is paused. Tap Try again to resume."}</p><Button variant="ghost" disabled={micBusy || busy} className="mt-1 h-11 px-0 text-primary" onClick={() => void testMic()}>Try again</Button></div>}
    {cameraBlocked && <Button variant="outline" disabled={busy} className="mt-3 h-12 w-full" onClick={() => { update({ mode: "audio" }); setCameraBlocked(false); setError(null); }}>Record audio only</Button>}
    <Button disabled={busy || micBusy || !beat || !validTempo(beat.bpm)} onClick={() => void start()} className="mt-7 h-14 w-full rounded-full font-display text-base font-bold">{busy ? <><Loader2 className="animate-spin" /> Preparing…</> : <><Circle className="h-3 w-3" fill="currentColor" /> Start recording</>}</Button>
    <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">{settings.countIn ? "Recording starts after a one-bar count-in" : "Recording starts on the next downbeat"}</p>
    {picker && active && <Sheet title="Choose a beat" onClose={closePicker}><div role="dialog" aria-label="Choose a beat"><div className="mb-3 grid grid-cols-2 rounded-full bg-surface-2 p-1">{(["saved", "explore"] as const).map((v) => <Button key={v} variant="ghost" className={`h-11 rounded-full capitalize ${source === v ? "bg-foreground text-background hover:bg-foreground" : "text-muted-foreground"}`} onClick={() => setSource(v)}>{v}</Button>)}</div><label className="mb-3 flex items-center gap-2 rounded-xl bg-surface-2 px-3"><Search className="h-4 w-4 text-muted-foreground" /><input aria-label="Search beats" placeholder="Search beats, producers, genres" value={query} onChange={(e) => setQuery(e.target.value)} className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none" /></label><ul className="divide-y divide-border">{list.map((b) => <li key={b.id} data-beat-id={b.id} className="flex min-w-0 items-center gap-2 py-3"><Cover index={beatIdx(b)} title={b.title} src={b.cover ?? null} size={40} /><div className="min-w-0 flex-1"><p className="break-words [overflow-wrap:anywhere] text-sm font-semibold">{b.title}</p><p className="mt-1 break-words text-xs text-muted-foreground">@{b.producer.replace(/^@+/, "")} {validTempo(b.bpm) ? `· ${b.bpm} BPM` : ""}</p>{beat?.id === b.id && <span className="text-xs text-muted-foreground">Selected</span>}</div><Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={previewId === b.id ? "Stop preview" : "Play preview"} title={previewId === b.id ? "Stop preview" : "Play preview"} onClick={() => void preview(b)}>{previewId === b.id ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button><Button variant="secondary" size="icon" className="h-11 w-11 shrink-0" aria-label="Select beat" aria-pressed={beat?.id === b.id} title={beat?.id === b.id ? "Selected" : "Select beat"} onClick={() => selectBeat(b)}>{beat?.id === b.id ? <Check className="h-5 w-5" /> : <PlusSelect />}</Button></li>)}{!list.length && <li className="py-6 text-center text-sm text-muted-foreground">{source === "saved" ? "No saved beats. Try Explore." : "No beats found."}</li>}</ul></div></Sheet>}

    {confirmExit && <Modal onClose={() => setConfirmExit(false)}><div role="dialog" aria-modal="true" aria-label="Discard session?"><h2 className="font-display text-xl font-bold">Discard {unsavedTakes.length} unsaved {unsavedTakes.length === 1 ? "take" : "takes"}?</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Takes you already saved stay in your library. This discards only the unsaved recordings in this session.</p><div className="mt-6 grid grid-cols-2 gap-3"><Button variant="secondary" className="h-12" onClick={() => setConfirmExit(false)}>Cancel</Button><Button className="h-12" onClick={exit}>Discard</Button></div></div></Modal>}
  </div>;
}
function PlusSelect() { return <Circle className="h-5 w-5" />; }

