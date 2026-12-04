import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, Circle, Home, Mic, Minus, Plus, Globe, Loader2, Pause, Play, RotateCcw, SlidersHorizontal, Square, Video, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Checkbox } from "@/components/ui/checkbox";
import { SoloNameField } from "./solo-name-field";
import { CoverPicker } from "./freestyle-cover-picker";
import { FreelPreviewPicker } from "./freel-preview-picker";
import { CaptionField } from "./freel-caption-field";
import { cleanCaption } from "./freels";
import { SoloSaveProgress } from "./solo-save-progress";
import { uploadErrorMessage } from "./recorder";
import { clampEdit, defaultEdit, editPlan, exportKey, parseTimingInput, reviewGains, TIMING_LIMIT_MS, TIMING_STEP_MS, type SoloEdit } from "./solo-export";
import { clearSaveCache, phaseLabel, persistSoloFile, prepareSoloFile, runSaveQueue, saveSoloTake, snapshotTake, SAVE_TAKE_ERROR, SAVE_VIDEO_ERROR, type SavePhase, type SaveSnapshot, type SoloFile } from "./solo-save";
import { takeWords } from "@/data/freestyleWords";
import { BEATS } from "./data";
import { durationLabel, type SoloCaptureResult } from "./solo-audio";
import { buildSoloTake, freestyleNameError, validSoloTake, reviewPreroll } from "./solo-take";
import { elapsedLabel, musicalPosition, timelineFill } from "./solo-record-clock";
import { CALL_REVEAL_MS } from "./call-ui";
import { useSoloRecord } from "./solo-record-state";
import { frameFit, mirrorsPreview } from "./solo-video";
import { MirroredWaveform } from "./mirrored-waveform";
import { WordPrompt } from "./word-prompt-view";
import { snapTrim, voicePeaksFrom } from "./solo-waveform";
import { useStore } from "./store";
import { Chip, Modal, Screen, Sheet } from "./ui";

export function SoloRecordingScreen() {
  const s = useStore();
  const { engine, settings: readySettings, addTake, retakeId, setRetakeId, error, setError, lifecycle, mix, setMix } = useSoloRecord();
  const [settings] = useState(() => ({ ...readySettings }));
  const beat = BEATS.find((b) => b.id === settings.beatId);
  const [bars] = useState(() => engine.session?.bars ?? 1);
  const [words, setWords] = useState(() => takeWords(bars));
  const cameraPreview = useRef<HTMLVideoElement | null>(null);
  const [view, setView] = useState<{ mirror: boolean }>(() => ({ mirror: mirrorsPreview(engine.camera?.getVideoTracks()[0]?.getSettings().facingMode, engine.cameraFacing) }));
  useEffect(() => {
    const v = cameraPreview.current, stream = engine.camera; if (!v || !stream) return;
    // Re-read on every size change (rotation, camera change) so fit and mirroring follow the active camera.
    const measure = () => {
      const t = stream.getVideoTracks()[0]?.getSettings() ?? {}, box = v.getBoundingClientRect();
      console.info("[solo-camera]", { width: t.width, height: t.height, aspectRatio: t.aspectRatio, facingMode: t.facingMode, videoWidth: v.videoWidth, videoHeight: v.videoHeight, boxWidth: Math.round(box.width), boxHeight: Math.round(box.height), fit: "cover" });
      setView({ mirror: mirrorsPreview(t.facingMode, engine.cameraFacing) });
    };
    v.addEventListener("loadedmetadata", measure); v.addEventListener("resize", measure);
    v.srcObject = stream; void v.play().catch(() => {});
    return () => { v.removeEventListener("loadedmetadata", measure); v.removeEventListener("resize", measure); v.srcObject = null; };
  }, [engine]);
  const readPosition = () => {
    const session = engine.session;
    return session ? musicalPosition(engine.now, session.startAt, session.bpm, session.bars, session.countInAt, session.duration) : null;
  };
  const [position, setPosition] = useState(readPosition);
  const [confirm, setConfirm] = useState<"discard" | "retake" | null>(null);
  // Secondary controls: hidden at take start; the countdown pauses while Mix or a confirmation is open.
  const [ctrl, setCtrl] = useState(false), [touches, setTouches] = useState(0);
  const [mixOpen, setMixOpen] = useState(false);
  const closeMix = () => { setMixOpen(false); setCtrl(true); setTouches((n) => n + 1); };
  useEffect(() => {
    if (!ctrl || mixOpen || confirm) return;
    const t = window.setTimeout(() => setCtrl(false), CALL_REVEAL_MS);
    return () => clearTimeout(t);
  }, [ctrl, mixOpen, confirm, touches]);
  // The live mix belongs to the Solo session ("Hear your voice" starts at zero once), so it survives Mix closing, Retake and the next take.
  const mixRef = useRef(mix); mixRef.current = mix;
  const finished = useRef(false), starting = useRef(false);
  const mounted = useRef(true);
  const [preparing, setPreparing] = useState(false);
  // Live voice peaks per beat, indexed by the shared AudioContext timeline (not by frame count).
  const peaks = useRef<(number | null)[]>([]), live = useRef({ index: -1, value: 0, at: 0 });
  const resetPeaks = () => { peaks.current = Array.from({ length: bars * 4 }, () => null); live.current = { index: -1, value: 0, at: 0 }; };
  if (peaks.current.length !== bars * 4) resetPeaks();
  // Manual Stop and automatic end share this one-shot path.
  const finish = async (interruption?: string) => {
    if (finished.current || starting.current || !beat || !engine.session) return;
    finished.current = true; setPreparing(true);
    const session = engine.session;
    if (engine.monitorGain) engine.monitorGain.gain.value = 0;
    let capture: Partial<SoloCaptureResult> | null = null, failure: string | null = null;
    try { capture = await engine.finishCapture(); }
    catch (e) { failure = e instanceof Error ? e.message : "Recording failed."; capture = (e as { result?: SoloCaptureResult }).result ?? null; }
    engine.releaseMic();
    if (!mounted.current) return;
    const take = buildSoloTake({ session, capture, error: failure, beat: { id: beat.id, title: beat.title, audioPath: beat.audioPath ?? null, producer: beat.producer, duration: beat.duration, genre: beat.genre, mood: beat.mood }, words: settings.words ? words : [], voicePeaks: [...peaks.current], headphones: settings.headphones, gains: { mic: mix.mic, voiceMonitor: settings.headphones ? mix.voice : 0, beatMonitor: mix.beat } });
    // A failed retake never displaces the previous take; the session keeps what was already valid.
    addTake(take, retakeId);
    if (interruption) setError(take.status === "ready" ? interruption : `${interruption} No playable performance was recovered. Your previous takes are still here.`);
    if (retakeId && take.status !== "ready") setError(failure ?? take.error ?? "Recording failed. Your previous take is still here.");
    setRetakeId(null);
    s.replace({ k: "solo-session" });
  };
  const finishRef = useRef(finish); finishRef.current = finish;
  useEffect(() => {
    const interrupted = (message: string) => { void finishRef.current(message); };
    engine.onInterruption = interrupted;
    return () => { if (engine.onInterruption === interrupted) engine.onInterruption = () => {}; };
  }, [engine]);
  useEffect(() => {
    mounted.current = true;
    engine.setMix(mixRef.current, settings.headphones);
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
        const next = musicalPosition(engine.now, session.startAt, session.bpm, session.bars, session.countInAt, session.duration);
        const now = engine.now;
        if (!next.countingIn && now >= session.startAt) {
          const index = Math.min(session.bars * 4 - 1, Math.floor((now - session.startAt) * session.bpm / 60));
          const peak = engine.micPeak();
          if (peak !== null) {
            peaks.current[index] = Math.max(peaks.current[index] ?? 0, peak);
            // Visual only: fast attack, ~120 ms release on the open column; stored peaks stay untouched.
            const l = live.current, decayed = l.index === index ? l.value * Math.exp(-(now - l.at) / .12) : 0;
            live.current = { index, value: Math.max(peak, decayed), at: now };
          }
        }
        setPosition(next);
        if (next.ended) { void finishRef.current(); return; }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [engine, beat, bars]);
  const restart = async () => {
    if (starting.current || !beat || finished.current) return;
    starting.current = true; setConfirm(null); setError(null);
    engine.stopTake(); setPosition(null);
    try {
      await engine.resume();
      if (!mounted.current) return;
      resetPeaks(); engine.beginTake(beat.bpm, settings, true); engine.setMix(mixRef.current, settings.headphones); setPosition(readPosition()); setWords(takeWords(bars)); finished.current = false;
    } catch (e) { setError(e instanceof Error ? e.message : "Audio couldn't restart."); }
    finally { starting.current = false; }
  };
  const changeMix = (key: keyof typeof mix, value: number) => {
    const next = { ...mix, [key]: value }; setMix(next); engine.setMix(next, settings.headphones);
  };
  const word = settings.words ? words[position?.wordGroup ?? 0] : undefined;
  const status = !position ? "Audio not started" : position.countingIn ? `COUNT-IN${position.beat >= 0 ? ` ${position.beat + 1} / 4` : ""}` : lifecycle !== "running" ? "Audio paused" : null;
  const fill = position && !position.countingIn ? timelineFill(position.elapsed, position.duration) : 0;
  // Camera edge to edge; X, word and Stop never move. Retake, Mix and the beat timeline fade as one group
  // with the call screen's reveal class and timeout. Every offset below is measured from the safe-area edge.
  return <section data-solo-recording className="absolute inset-0 z-20 touch-manipulation select-none overflow-hidden bg-background" onPointerDownCapture={() => { if (ctrl) setTouches((n) => n + 1); }}>
    {/* Background layer: the only tap target that toggles the secondary controls. Panels and buttons are siblings, never children. */}
    <div data-solo-frame className="absolute inset-0" onClick={() => setCtrl((c) => !c)}>
      {settings.mode === "video"
        ? <video ref={cameraPreview} muted playsInline autoPlay aria-label="Camera preview" data-fit="cover" data-mirrored={view.mirror} style={view.mirror ? { transform: "scaleX(-1)" } : undefined} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
        : <div className="absolute inset-0 grid place-items-center"><Mic aria-hidden className="h-12 w-12 text-muted-foreground/40" /></div>}
      {word && <WordPrompt word={word} anchor="stop" />}
    </div>
    <Button variant="glass" size="icon" aria-label="Close take" className="absolute z-10 h-11 w-11 rounded-full [&_svg]:size-6" style={{ left: "calc(env(safe-area-inset-left) + 16px)", top: "calc(env(safe-area-inset-top) + 12px)" }} onClick={() => setConfirm("discard")}><X /></Button>
    {status && <span role="status" className="call-glass pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-bold tabular-nums" style={{ top: "calc(env(safe-area-inset-top) + 16px)" }}>{status}</span>}
    {error && <div role="alert" className="call-glass pointer-events-none absolute inset-x-4 z-10 rounded-2xl px-4 py-2 text-center text-sm text-primary" style={{ top: "calc(env(safe-area-inset-top) + 68px)" }}>{error}</div>}
    <div data-solo-controls className="pointer-events-none absolute inset-x-0 z-10 h-0" style={{ bottom: "env(safe-area-inset-bottom)" }}>
      <Button variant="glass" size="icon" aria-label="Stop take" className="pointer-events-auto absolute bottom-[44px] left-[calc(50%-30px)] h-[60px] w-[60px] rounded-full [&_svg]:size-6" disabled={preparing} onClick={() => void finish()}><Square fill="currentColor" /></Button>
      <div data-solo-secondary aria-hidden={!ctrl} className="call-reveal pointer-events-auto absolute inset-x-0 bottom-0 h-0">
        <Button variant="glass" size="icon" aria-label="Retake" tabIndex={ctrl ? 0 : -1} className="absolute bottom-[50px] left-[calc(50%-100px)] h-12 w-12 rounded-full [&_svg]:size-5" onClick={() => !position || position.countingIn ? void restart() : setConfirm("retake")}><RotateCcw /></Button>
        <Button variant="glass" size="icon" aria-label="Mix" tabIndex={ctrl ? 0 : -1} className="absolute bottom-[50px] left-[calc(50%+52px)] h-12 w-12 rounded-full [&_svg]:size-5" onClick={() => setMixOpen(true)}><SlidersHorizontal /></Button>
        <div role="progressbar" aria-label="Beat progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fill * 100)} data-solo-timeline className="pointer-events-none absolute inset-x-6 bottom-[22.5px] h-[3px] overflow-hidden rounded-full bg-foreground/25"><div className="h-full rounded-full bg-foreground" style={{ width: `${fill * 100}%` }} /></div>
      </div>
    </div>
    {preparing && <div role="status" aria-live="polite" className="absolute inset-0 z-30 grid place-items-center bg-background/80"><p className="flex items-center gap-2 text-sm font-semibold"><Loader2 className="h-4 w-4 animate-spin" />Finishing recording…</p></div>}
    {confirm && !preparing && <Modal onClose={() => setConfirm(null)}><div role="dialog" aria-modal="true" aria-label="Discard this take?"><h2 className="font-display text-xl font-bold">Discard this take?</h2><div className="mt-6 grid grid-cols-2 gap-3"><Button variant="secondary" className="h-12" onClick={() => setConfirm(null)}>Cancel</Button><Button className="h-12" onClick={() => { if (confirm === "retake") void restart(); else { engine.stopTake(); setRetakeId(null); s.pop(); } }}>Discard</Button></div></div></Modal>}
    {mixOpen && <Sheet title="Mix" onClose={closeMix}><div role="dialog" aria-label="Mix" className="space-y-4">{([{ key: "beat", label: "Beat volume" }, { key: "voice", label: "Hear your voice" }] as const).map((row) => <div key={row.key}><div className="flex items-center justify-between gap-2 text-sm"><span>{row.label}</span><span className="text-xs tabular-nums text-muted-foreground">{Math.round(mix[row.key] * 100)}%</span></div><Slider thumbLabel={row.label} className="h-11" min={0} max={1} step={.01} value={[mix[row.key]]} disabled={row.key === "voice" && !settings.headphones} onValueChange={(v) => changeMix(row.key, v[0] ?? 0)} /></div>)}{!settings.headphones && <p className="text-xs leading-relaxed text-muted-foreground">Your voice stays out of the speaker while recording to avoid feedback.</p>}<Button className="h-12 w-full rounded-full" onClick={closeMix}>Done</Button></div></Sheet>}
  </section>;
}

type SoloSaved = { key: string; visibility: "public" | "private"; path: string };
export const SAVE_ERROR = SAVE_TAKE_ERROR;

/** Review: synced playback, trim/timing/mix edits, then Save (private) or Post (public after confirmation). */
export function SoloReviewScreen() {
  const s = useStore();
  const { engine, take, takes, patchTake, removeTake, openReview, setRetakeId, resetSession, update: updateSettings } = useSoloRecord();
  const beat = take ? { ...(BEATS.find((b) => b.id === take.beat.id) ?? { producer: "", genre: "", mood: "", duration: "" }), ...take.beat, bpm: take.bpm } : undefined;
  const ready = take?.status === "ready" && !!take.audio;
  const length = take?.musicalDuration ?? 0;
  const [load, setLoad] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [confirm, setConfirm] = useState<"retake" | "home" | "discard" | null>(null);
  const hp = take?.headphones !== false;
  const [edit, setEditState] = useState<SoloEdit>(() => ({ ...(take?.edit ?? defaultEdit(length)) }));
  const [timingInput, setTimingInput] = useState(() => String(edit.timingMs));
  const [op, setOp] = useState<"idle" | "saving" | "posting" | "publishing">("idle");
  const [opError, setOpError] = useState<string | null>(null);
  const [opDetail, setOpDetail] = useState<string | null>(null);
  const [phase, setPhase] = useState<SavePhase | null>(null);
  const [phaseProgress, setPhaseProgress] = useState<number | undefined>();
  const [fileKey, setFileKey] = useState<string | null>(null);
  const [fileDur, setFileDur] = useState<number | null>(null);
  const [saved, setSaved] = useState<SoloSaved | null>(null);
  const [postOpen, setPostOpen] = useState(false);
  const videoPreview = useRef<HTMLVideoElement | null>(null);
  const [videoFit, setVideoFit] = useState<"cover" | "contain">("cover");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const origin = useRef<number | null>(null), posRef = useRef(0), lock = useRef(false), meta = useRef({ preroll: take ? reviewPreroll(take).value : 0, beatLength: 0 });
  const editRef = useRef(edit); editRef.current = edit;
  const opLock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const takeId = take?.id ?? null;
  useEffect(() => { if (!take?.video) { setVideoUrl(null); return; } const url = URL.createObjectURL(take.video.blob); setVideoUrl(url); return () => URL.revokeObjectURL(url); }, [take?.video?.blob]);
  const key = take ? snapshotTake({ ...take, edit }).key : "";
  const busy = op !== "idle";
  const savedCurrent = !!saved && saved.key === key && take?.saved?.title === take?.name?.trim() && (take?.saved?.cover ?? null) === (take?.cover ?? null) && (take?.saved?.previewStart ?? null) === (take?.video ? take?.previewStart ?? null : null) && (take?.saved?.caption ?? "") === cleanCaption(take?.caption);
  const nameError = freestyleNameError(take?.name ?? "");
  const beatSec = take && take.bpm > 0 ? 60 / take.bpm : 1;
  useEffect(() => { setEditState({ ...(take?.edit ?? defaultEdit(length)) }); setSaved(take?.saved?.key ? { ...take.saved, key: take.saved.key } : null); setTimingInput(String(take?.edit?.timingMs ?? 0)); setFileKey(null); setFileDur(null); setOpError(null); }, [takeId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!take || !take.audio || !ready || !beat) { setLoad("error"); setLoadError(take?.error ?? (beat ? "No take was recorded." : "The beat for this take is unavailable.")); return; }
    let live = true; setLoad("loading"); setLoadError(null);
    engine.prepareReview(take.id, take.audio.blob, beat).then((r) => {
      if (!live) return; meta.current = { preroll: reviewPreroll(take).value, beatLength: r.beatDuration };
      // Rebuild the voice peaks from the decoded take so the picture matches the captured audio exactly.
      const src = engine.reviewSources(take.id);
      if (src) {
        const ch = Array.from({ length: src.voice.numberOfChannels }, (_, i) => src.voice.getChannelData(i));
        patchTake(take.id, { voicePeaks: voicePeaksFrom(ch, src.voice.sampleRate, meta.current.preroll, take.bpm, take.bars * 4, take.musicalDuration) });
      }
      setLoad("ready");
    }).catch((e: unknown) => { if (live) { setLoad("error"); setLoadError(e instanceof Error ? e.message : "The take couldn't be loaded."); } });
    return () => { live = false; };
  }, [takeId, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { engine.stopReview(); videoPreview.current?.pause(); }, [engine]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      if (origin.current === null) return;
      const end = editRef.current.trimEnd;
      const t = Math.min(end, Math.max(0, engine.now - origin.current));
      posRef.current = t; setPos(t);
      const video = videoPreview.current; if (video && Math.abs(video.currentTime - (t + meta.current.preroll)) > .12) video.currentTime = Math.max(0, t + meta.current.preroll);
      if (t >= end) { videoPreview.current?.pause(); engine.stopReview(); origin.current = null; setPlaying(false); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, engine]);
  const stop = () => { videoPreview.current?.pause(); engine.stopReview(); origin.current = null; setPlaying(false); };
  const startAt = (from: number) => {
    if (!takeId) return;
    const e = editRef.current;
    const plan = editPlan(e, meta.current.preroll, meta.current.beatLength, from);
    if (plan.remaining <= 0) return;
    origin.current = engine.playReview(takeId, plan, reviewGains(e)); posRef.current = plan.from; setPos(plan.from); setPlaying(true);
    const v = videoPreview.current; if (v) { v.currentTime = Math.max(0, plan.from + meta.current.preroll); void v.play().catch(() => {}); }
  };
  const toggle = async () => {
    if (lock.current || load !== "ready") return; lock.current = true;
    try {
      if (playing) { const t = posRef.current; stop(); setPos(t); return; }
      await engine.resume();
      const e = editRef.current;
      startAt(posRef.current >= e.trimEnd - .05 || posRef.current < e.trimStart ? e.trimStart : posRef.current);
    } catch (e) { setLoad("error"); setLoadError(e instanceof Error ? e.message : "Playback couldn't start."); }
    finally { lock.current = false; }
  };
  const seek = (value: number) => {
    const e = editRef.current;
    const t = Math.max(e.trimStart, Math.min(e.trimEnd, value)); posRef.current = t; setPos(t);
    if (videoPreview.current) videoPreview.current.currentTime = Math.max(0, t + meta.current.preroll);
    if (playing && !lock.current) { try { startAt(t); } catch { stop(); } }
  };
  const setEdit = (patch: Partial<SoloEdit>) => {
    if (busy) return;
    const next = clampEdit({ ...editRef.current, ...patch }, length);
    editRef.current = next; setEditState(next); setOpError(null);
    if ("timingMs" in patch) setTimingInput(String(next.timingMs));
    if (take) patchTake(take.id, { edit: next });
    if ("voice" in patch || "beat" in patch) engine.setReviewGains(reviewGains(next));
    if ("timingMs" in patch && playing && takeId && origin.current !== null) {
      const t = Math.max(next.trimStart, Math.min(next.trimEnd, engine.now - origin.current));
      engine.updateReviewTiming(takeId, editPlan(next, meta.current.preroll, meta.current.beatLength, t));
    }
    // Trim changes rebuild playback; timing alone never restarts beat or camera.
    if (("trimStart" in patch || "trimEnd" in patch) && playing) { const t = Math.max(next.trimStart, Math.min(next.trimEnd, posRef.current)); posRef.current = t; setPos(t); if (t < next.trimEnd - .02) { try { startAt(t); } catch { stop(); } } else stop(); }
    else if (posRef.current < next.trimStart || posRef.current > next.trimEnd) { const t = Math.max(next.trimStart, Math.min(next.trimEnd, posRef.current)); posRef.current = t; setPos(t); }
  };
  /** Freezes the current edits/name into the same snapshot Save all uses, so both share one path. */
  const snapshot = (): SaveSnapshot => {
    if (!take) throw new Error("render:No take.");
    const edit = clampEdit(editRef.current, length);
    return snapshotTake({ ...take, edit });
  };
  /** Renders + encodes + verifies once per version (take + beat + edits); reused by Save and Post. */
  const prepareFile = async (snap: SaveSnapshot): Promise<SoloFile> => {
    if (!take) throw new Error("render:No take.");
    const f = await prepareSoloFile(engine, take, snap, (p, progress) => { if (mounted.current) { setPhase(p); setPhaseProgress(progress); } });
    if (mounted.current) { setFileKey(f.key); setFileDur(f.duration); }
    return f;
  };
  /** Upload (once per version) then upsert the take's single library row; retries resume where they failed. */
  const persist = async (f: SoloFile, visibility: "public" | "private", title: string) => {
    if (!take) throw new Error("render:No take.");
    const cover = take.cover ?? null;
    const previewStart = take.video ? take.previewStart ?? null : null;
    const uid = s.uid; if (!uid) throw new Error("auth:not signed in");
    const meta = snapshot();
    const out = await persistSoloFile({ uid, addSession: s.addSession }, take, f, visibility, title, (p) => { if (mounted.current) { setPhase(p); setPhaseProgress(undefined); } }, cover, previewStart, { caption: meta.caption, words: meta.words });
    const next = { key: f.key, visibility, path: out.path }; if (mounted.current) setSaved(next);
    // The save reference belongs to this take only; the rest of the session is untouched.
    patchTake(take.id, { name: title.trim(), saved: { path: out.path, visibility, key: f.key, title: title.trim(), cover, previewStart, caption: meta.caption }, saveState: "saved", saveError: null });
    return next;
  };
  const describe = (e: unknown) => {
    const m = e instanceof Error ? e.message : String(e);
    if (m.startsWith("render:")) return m.slice(7);
    if (m === "encode") return "The audio file couldn’t be created. Check your connection and try again.";
    if (m.startsWith("record:")) return "The file was uploaded but your library couldn't be updated.";
    if (m === "network:offline") return "You're offline.";
    if (/exported file/.test(m)) return m;
    return uploadErrorMessage(e);
  };
  const run = async (kind: "saving" | "posting" | "publishing", job: () => Promise<void>) => {
    if (opLock.current || load !== "ready" || nameError) return;
    opLock.current = true; setOp(kind); setOpError(null); setOpDetail(null); setPhase(null); stop();
    try {
      // Fail fast offline: nothing is rendered, uploaded or counted.
      if (kind !== "posting" && typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("network:offline");
      await job();
    }
    catch (e) { console.error("[solo] save/post", e); if (mounted.current) { setOpError(kind === "posting" ? "Couldn't prepare your post. Try again." : take?.video ? SAVE_VIDEO_ERROR : SAVE_ERROR); setOpDetail(describe(e)); } }
    finally { opLock.current = false; if (mounted.current) { setOp("idle"); setPhase(null); } }
  };
  const onSave = () => void run("saving", async () => {
    if (!take) throw new Error("render:No take.");
    const f = await prepareFile(snapshot());
    // Save never widens visibility: a new take stays private; an already posted take stays posted.
    await persist(f, take.saved?.visibility === "public" ? "public" : "private", take.name ?? "");
    s.toast(take.saved?.visibility === "public" ? "Post updated" : "Saved to your library");
  });
  const onPost = () => void run("posting", async () => {
    await prepareFile(snapshot());
    if (mounted.current) setPostOpen(true);
  });
  const confirmPost = () => {
    const title = take?.name ?? "";
    void run("publishing", async () => {
      const f = await prepareFile(snapshot());
      await persist(f, "public", title);
      if (mounted.current) setPostOpen(false);
      s.toast("Posted to your profile");
    });
  };
  // Back to session always keeps the take and its edits; discarding is a separate explicit action.
  const leave = () => { stop(); engine.discardReview(); origin.current = null; openReview(null); s.pop(); };
  const leaveHome = () => { stop(); engine.discardReview(); origin.current = null; resetSession(); s.goTab("home"); };
  const unsavedOthers = takes.filter((t) => t.id !== take?.id && t.status === "ready" && !t.saved);
  const askHome = () => { if (busy) return; unsavedOthers.length ? setConfirm("home") : leaveHome(); };
  /** Retake is scoped to this take: its beat and settings are snapshotted, the session keeps the rest. */
  const startRetake = () => {
    if (!take) return;
    updateSettings({ beatId: take.beat.id, headphones: take.headphones, mode: take.video ? "video" : "audio", countIn: take.timing.countInAt !== null, words: take.words.length > 0 });
    setRetakeId(take.id);
    stop(); engine.discardReview(); origin.current = null; openReview(null);
    s.reset();
  };
  const discard = () => { if (!take || busy) return; stop(); engine.discardReview(); clearSaveCache(take.id); removeTake(take.id); openReview(null); if (takes.length > 1) s.pop(); else { resetSession(); s.goTab("home"); } };
  const status = savedCurrent ? (saved?.visibility === "public" ? "Posted to your profile" : "Saved to your library · private") : take?.saved ? "Session changes not saved · library version unchanged" : fileKey === key ? "File ready · not saved yet" : "Kept in this session only — not saved yet.";
  return <section data-solo-review className="absolute inset-0 z-20 overflow-y-auto overscroll-contain bg-background safe-top">
    <div className="mx-auto flex min-h-full w-full max-w-xl flex-col px-6 md:px-10">
      <header className="relative flex min-h-12 items-center justify-center">
        <Button variant="secondary" size="icon" disabled={busy} className="absolute left-0 h-11 w-11 rounded-full" aria-label="Back to session" onClick={leave}><ChevronLeft /></Button>
        <h1 className="font-display text-xl font-bold">Review</h1>
      </header>
      <div className="mt-6"><div className="mb-4">{take && <SoloNameField take={take} disabled={busy} prefix="review-name" />}</div><div className="text-center">
        <p className="break-words font-display text-2xl font-bold uppercase leading-tight">{take?.beat.title ?? "Beat unavailable"}</p>
        {beat && <p className="mt-2 break-all text-sm text-muted-foreground">@{beat.producer.replace(/^@/, "")}</p>}
        <div className="mt-3 flex flex-wrap justify-center gap-2">{take && <Chip>{take.bpm} BPM</Chip>}{take && <Chip>{take.bars} bars</Chip>}{beat?.key && <Chip>{beat.key}</Chip>}</div>
      </div>
      </div>
      <div className="flex flex-1 flex-col justify-center py-6">
        {load === "error" ? <div role="alert" className="rounded-xl border border-primary/40 bg-primary/10 p-4 text-center"><p className="text-sm">{loadError} Nothing was saved.</p>{ready && <Button variant="ghost" className="mt-2 h-11 text-primary" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>}</div> : <>
          {videoUrl && <video ref={videoPreview} src={videoUrl} muted playsInline preload="auto" aria-label="Recorded video" data-mirrored={take?.video?.mirrored === true} style={take?.video?.mirrored ? { transform: "scaleX(-1)" } : undefined} onLoadedMetadata={(e) => setVideoFit(frameFit(e.currentTarget.videoWidth, e.currentTarget.videoHeight))} className={`mx-auto mb-4 block aspect-[9/16] h-[min(46svh,28rem)] rounded-3xl ${videoFit === "contain" ? "bg-black object-contain" : "bg-surface object-cover"}`} />}
          {take && <MirroredWaveform height={150} duration={take.musicalDuration} bars={take.bars} beatSec={beatSec} beatPeaks={take.beatPeaks ?? []} voicePeaks={take.voicePeaks ?? []} position={pos} voiceShift={edit.timingMs / 1000}
            trim={{ start: edit.trimStart, end: edit.trimEnd }} disabled={load !== "ready" || busy}
            onTrim={(edge, t) => { const e = editRef.current; const v = snapTrim(edge, t, beatSec, length, edge === "start" ? e.trimEnd : e.trimStart); if (v !== e[edge === "start" ? "trimStart" : "trimEnd"]) setEdit(edge === "start" ? { trimStart: v } : { trimEnd: v }); }}
            onSeek={seek} />}
          <div className="mt-5 grid grid-cols-3 items-center">
            <span className="text-sm tabular-nums text-muted-foreground">{elapsedLabel(pos - edit.trimStart)}</span>
            <div className="flex justify-center"><Button size="icon" aria-label={playing ? "Pause" : "Play"} disabled={busy || load !== "ready"} onClick={() => void toggle()} className="h-20 w-20 rounded-full bg-foreground text-background hover:bg-foreground/90">{load === "loading" ? <Loader2 className="h-7 w-7 animate-spin" /> : playing ? <Pause className="h-8 w-8" fill="currentColor" /> : <Play className="ml-1 h-8 w-8" fill="currentColor" />}</Button></div>
            <span className="text-right text-sm tabular-nums text-muted-foreground">{elapsedLabel(edit.trimEnd - edit.trimStart)}</span>
          </div>
          <div className="mt-6 rounded-2xl border border-border bg-surface p-4">
            <p className="text-sm font-semibold">Voice timing</p>
            <p className="mt-1 text-xs text-muted-foreground">Nudge it if you land ahead of or behind the beat</p>
            <div className="mt-3 flex items-center justify-between gap-3">
              <Button variant="secondary" size="icon" aria-label="Move voice earlier by 2 ms" className="h-11 w-11 rounded-full" disabled={load !== "ready" || busy || edit.timingMs <= -TIMING_LIMIT_MS} onClick={() => setEdit({ timingMs: editRef.current.timingMs - TIMING_STEP_MS })}><Minus className="h-4 w-4" /></Button>
              <label className="flex items-baseline gap-1">
                <span className="sr-only">Voice timing in milliseconds</span>
                <input type="number" inputMode="numeric" step={1} min={-TIMING_LIMIT_MS} max={TIMING_LIMIT_MS} value={timingInput} disabled={load !== "ready" || busy}
                  onChange={(ev) => { const text = ev.currentTarget.value; setTimingInput(text); const v = parseTimingInput(text); if (v !== null) { setEdit({ timingMs: v }); setTimingInput(text); } }}
                  onBlur={(ev) => { const v = parseTimingInput(ev.currentTarget.value); if (v !== null) setEdit({ timingMs: v }); else setTimingInput(String(editRef.current.timingMs)); }}
                  onKeyDown={(ev) => { if (ev.key === "Enter") ev.currentTarget.blur(); }}
                  className="w-20 rounded-lg bg-transparent text-center font-display text-xl font-bold tabular-nums outline-none focus:bg-surface-2" />
                <span className="text-sm text-muted-foreground">ms</span>
              </label>
              <Button variant="secondary" size="icon" aria-label="Delay voice by 2 ms" className="h-11 w-11 rounded-full" disabled={load !== "ready" || busy || edit.timingMs >= TIMING_LIMIT_MS} onClick={() => setEdit({ timingMs: editRef.current.timingMs + TIMING_STEP_MS })}><Plus className="h-4 w-4" /></Button>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground"><span>{edit.timingMs === 0 ? "Original position" : edit.timingMs > 0 ? `Voice ${edit.timingMs} ms later` : `Voice ${-edit.timingMs} ms earlier`}</span>{edit.timingMs !== 0 && <Button variant="ghost" className="h-11 px-2 text-xs underline" disabled={busy} onClick={() => setEdit({ timingMs: 0 })}>Reset</Button>}</div>
          </div>
          <div className="mt-3 space-y-4 rounded-2xl border border-border bg-surface p-4">
            <p className="text-sm font-semibold">Mix</p>
            {(["voice", "beat"] as const).map((k) => <div key={k}><div className="mb-2 flex justify-between text-sm"><span className={k === "voice" ? "text-primary" : "text-muted-foreground"}>{k === "voice" ? "Voice" : "Beat"}</span><span className="tabular-nums text-muted-foreground">{Math.round(edit[k] * 100)}%</span></div>
              <Slider thumbLabel={`${k === "voice" ? "Voice" : "Beat"} volume`} className="h-8" min={0} max={1} step={.01} value={[edit[k]]} disabled={load !== "ready" || busy} onValueChange={([v]) => setEdit({ [k]: v ?? 0 })} /></div>)}
            {!hp && <p className="text-xs leading-relaxed text-muted-foreground">Recorded through the phone speaker: your microphone may still have picked up a little of the beat.</p>}
          </div>
          {take && <div className="mt-4 rounded-2xl border border-border bg-surface p-3"><div className="mb-3 border-b border-border pb-3"><CaptionField value={take.caption ?? ""} onChange={(caption) => patchTake(take.id, { caption })} disabled={busy} /></div><CoverPicker cover={take.cover ?? null} onChange={(cover) => patchTake(take.id, { cover })} name={s.me.name} photo={s.me.photo} disabled={busy} />{take.video && <div className="mt-3 border-t border-border pt-3"><FreelPreviewPicker blob={take.video.blob} mirrored={take.video.mirrored === true} offset={edit.trimStart + reviewPreroll(take).value} duration={Math.max(0, edit.trimEnd - edit.trimStart)} cover={take.cover ?? null} value={take.previewStart ?? null} onChange={(previewStart) => patchTake(take.id, { previewStart })} onCoverChange={(cover) => patchTake(take.id, { cover, previewStart: null })} disabled={busy} /></div>}</div>}
          <div className="mt-4">{busy && phase ? <SoloSaveProgress phase={phase} progress={phaseProgress} /> : <p role="status" className="text-center text-xs leading-relaxed text-muted-foreground">{status}</p>}</div>
          {savedCurrent && saved?.visibility === "public" && <Button variant="outline" className="mt-4 h-12 w-full rounded-full" onClick={() => { stop(); const post = s.mySessions.find((x) => x.id === take?.id); if (post) s.push({ k: "session", s: post }); }}><Play className="h-4 w-4" />View post</Button>}
          {savedCurrent && <Button variant="outline" className="mt-4 h-12 w-full rounded-full border-border font-display text-sm font-bold" onClick={askHome}><Home className="h-4 w-4" /> Back to Home</Button>}
          {opError && <div role="alert" className="mt-3 rounded-xl border border-primary/40 bg-primary/10 p-3 text-center"><p className="text-sm font-semibold">{opError}</p>{opDetail && <p className="mt-1 text-xs text-muted-foreground">{opDetail} Your take and edits are still here.</p>}</div>}
        </>}
      </div>
      <footer className="sticky bottom-0 -mx-6 grid grid-cols-2 gap-3 bg-background px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:-mx-10 md:px-10">
        <Button variant="secondary" disabled={busy} className="h-12 rounded-full" onClick={() => setConfirm("retake")}><RotateCcw className="h-4 w-4" /> Retake</Button>
        <Button variant="ghost" disabled={busy || !take} className="h-12 rounded-full" onClick={() => setConfirm("discard")}><Trash2 className="h-4 w-4" />Don’t save</Button>
        <Button variant="secondary" disabled={busy || load !== "ready" || !!nameError} className="h-14 rounded-full" onClick={onSave}>{op === "saving" ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : savedCurrent ? <><Check className="h-4 w-4" /> Saved</> : "Save"}</Button>
        <Button disabled={busy || load !== "ready" || !!nameError} className="h-14 rounded-full text-primary-foreground" onClick={onPost}>{op === "posting" ? <><Loader2 className="h-4 w-4 animate-spin" /> Posting…</> : savedCurrent && saved?.visibility === "public" ? "Posted" : "Post"}</Button>
      </footer>
    </div>
    {confirm === "discard" && <Modal onClose={() => setConfirm(null)}><div role="dialog" aria-modal="true" aria-label="Discard this freestyle?"><h2 className="font-display text-xl font-bold">Discard this freestyle?</h2><p className="mt-2 text-sm text-muted-foreground">Only this session recording will be removed. Saved files and published posts stay in your library.</p><div className="mt-6 grid grid-cols-2 gap-3"><Button variant="secondary" className="h-12" onClick={() => setConfirm(null)}>Cancel</Button><Button className="h-12" onClick={discard}>Discard</Button></div></div></Modal>}
    {confirm === "retake" && <Modal onClose={() => setConfirm(null)}><div role="dialog" aria-modal="true" aria-label="Retake this take?"><h2 className="font-display text-xl font-bold">Retake this take?</h2><p className="mt-2 text-sm text-muted-foreground">The new recording replaces this take only when it finishes successfully. Your other takes stay untouched.</p><div className="mt-6 grid grid-cols-2 gap-3"><Button variant="secondary" className="h-12" onClick={() => setConfirm(null)}>Cancel</Button><Button className="h-12" onClick={() => { setConfirm(null); startRetake(); }}>Retake</Button></div></div></Modal>}
    {confirm === "home" && <Modal onClose={() => setConfirm(null)}><div role="dialog" aria-modal="true" aria-label="Leave without saving?"><h2 className="font-display text-xl font-bold">Leave without saving?</h2><p className="mt-2 text-sm text-muted-foreground">{unsavedOthers.length} more {unsavedOthers.length === 1 ? "take isn't" : "takes aren't"} saved yet. Leaving discards {unsavedOthers.length === 1 ? "it" : "them"}.</p><div className="mt-6 grid grid-cols-2 gap-3"><Button variant="secondary" className="h-12" onClick={() => setConfirm(null)}>Cancel</Button><Button className="h-12" onClick={leaveHome}>Discard and leave</Button></div></div></Modal>}
    {postOpen && <Modal onClose={() => { if (op !== "publishing") setPostOpen(false); }}><div role="dialog" aria-modal="true" aria-label="Post freestyle">
      <h2 className="font-display text-xl font-bold">Post freestyle</h2>
      <p className="mt-2 text-sm text-muted-foreground">File ready · {durationLabel(fileDur ?? edit.trimEnd - edit.trimStart)}. Posting makes it public on your profile.</p>
      <div className="mt-4">{take && <SoloNameField take={take} disabled={op === "publishing"} prefix="post-name" />}</div>
      {op === "publishing" && phase && <div className="mt-4"><SoloSaveProgress phase={phase} progress={phaseProgress} /></div>}
      {opError && op === "idle" && <p role="alert" className="mt-3 text-sm text-primary">{opError}</p>}
      <div className="mt-6 grid grid-cols-2 gap-3"><Button variant="secondary" className="h-12" disabled={op === "publishing"} onClick={() => setPostOpen(false)}>Cancel</Button><Button className="h-12" disabled={op === "publishing" || !!nameError} onClick={confirmPost}>{op === "publishing" ? <><Loader2 className="h-4 w-4 animate-spin" /> Posting…</> : <><Globe className="h-4 w-4" /> Post</>}</Button></div>
    </div></Modal>}
  </section>;
}

/** Session summary: per-take Review plus a real Save / Save all queue over the selected takes. */
export function SoloSessionScreen({ active = true }: { active?: boolean }) {
  const s = useStore();
  const { engine, takes, selectedTakes, patchTake, removeTake, openReview, error, setError, setRetakeId, resetSession } = useSoloRecord();
  const [finished, setFinished] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [discardId, setDiscardId] = useState<string | null>(null);
  const [leftover, setLeftover] = useState(0);
  const [nameIssue, setNameIssue] = useState(false);
  const [run, setRun] = useState<null | { total: number; done: number; current: string; phase: SavePhase; progress?: number | undefined }>(null);
  const saveLock = useRef(false);
  const running = !!run;
  const unsaved = takes.filter((t) => !t.saved);
  const valid = takes.filter(validSoloTake);
  const failedCount = takes.filter((t) => t.saveState === "failed").length;
  const exit = () => { engine.discardReview(); engine.stopPlayback(); resetSession(); s.goTab("home"); };
  const askExit = () => { if (running) return; if (unsaved.length) setConfirmExit(true); else exit(); };
  const open = (id: string) => { if (running) return; engine.stopReview(); setError(null); openReview(id); s.push({ k: "solo-review" }); };
  const discard = () => { if (!discardId || running) return; engine.discardReview(); clearSaveCache(discardId); removeTake(discardId); setDiscardId(null); if (takes.length === 1) exit(); };
  /** Save and Save all share the Review path: frozen snapshots, one take at a time, private visibility. */
  const startSave = async (retryFailed = false) => {
    if (saveLock.current) return;
    const pool = retryFailed ? takes.filter((t) => t.saveState === "failed" && validSoloTake(t)) : selectedTakes.map((x) => x.take);
    if (!pool.length) return;
    const items = pool.map((take) => ({ take, snap: snapshotTake(take) }));
    if (items.some((i) => freestyleNameError(i.snap.name))) { setNameIssue(true); return; }
    setNameIssue(false); setError(null);
    const uid = s.uid;
    if (!uid) { setError("Your session expired. Sign in again and retry — your takes are still here."); return; }
    saveLock.current = true;
    items.forEach((i) => patchTake(i.take.id, { saveState: "pending", saveError: null }));
    const nameOf = (id: string) => items.find((i) => i.take.id === id)?.snap.name ?? "";
    setRun({ total: items.length, done: 0, current: items[0]?.snap.name ?? "", phase: "preparing-audio" });
    const result = await runSaveQueue(items, (item, onPhase) => saveSoloTake({ engine, uid, addSession: s.addSession }, item.take, item.snap, "private", onPhase), (ev) => {
      if (ev.type === "phase") { patchTake(ev.takeId, { saveState: "saving" }); setRun((r) => (r ? { ...r, current: nameOf(ev.takeId), phase: ev.phase, progress: ev.progress } : r)); }
      if (ev.type === "saved") {
        patchTake(ev.takeId, { saveState: "saved", saveError: null, saved: { path: ev.path, visibility: items.find((i) => i.take.id === ev.takeId)?.take.saved?.visibility === "public" ? "public" : "private", key: ev.key, title: nameOf(ev.takeId), cover: items.find((i) => i.take.id === ev.takeId)?.snap.cover ?? null, previewStart: items.find((i) => i.take.id === ev.takeId)?.snap.previewStart ?? null, caption: items.find((i) => i.take.id === ev.takeId)?.snap.caption ?? "" } });
        setRun((r) => (r ? { ...r, done: r.done + 1 } : r));
      }
      if (ev.type === "failed") { patchTake(ev.takeId, { saveState: "failed", saveError: ev.message }); setRun((r) => (r ? { ...r, done: r.done + 1 } : r)); }
    });
    setRun(null);
    saveLock.current = false;
    if (result.aborted) {
      // Global auth failure: takes never attempted go back to pending instead of fake failures.
      items.forEach((i) => { if (!result.saved.includes(i.take.id) && !result.failed.some((f) => f.id === i.take.id)) patchTake(i.take.id, { saveState: null }); });
      setError("Your session expired. Sign in again and retry — your takes are still here.");
      return;
    }
    if (result.failed.length) { setError(`${result.failed.length} of ${items.length} couldn't be saved. Retry failed to try again — saved ones stay saved.`); return; }
    s.toast(items.length > 1 ? `Saved ${items.length} freestyles to your library` : "Saved to your library");
    // Deselected, unsaved takes are never lost in the automatic return: ask first.
    const remaining = takes.filter((t) => !t.saved && validSoloTake(t) && !items.some((i) => i.take.id === t.id));
    if (remaining.length) setLeftover(remaining.length); else exit();
  };
  // A body-level keyboard-safe portal cannot inherit the stack wrapper's hidden class.
  if (!active) return null;
  return <Screen keyboardSafe title="Review session" onBack={askExit}>
    <div data-solo-session className="mx-auto flex min-h-full w-full max-w-xl flex-col px-5 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-8">
      <p className="mt-2 text-sm text-muted-foreground">{takes.length} {takes.length === 1 ? "freestyle" : "freestyles"} · {selectedTakes.length} selected</p>
      {error && <p role="alert" className="mt-4 text-sm text-primary">{error}</p>}
      {nameIssue && <p role="alert" className="mt-3 text-sm text-primary">Fix the highlighted names before saving.</p>}
      {valid.length > 1 && <Button variant="ghost" className="mt-3 h-11 self-start px-0" disabled={running} onClick={() => valid.forEach((t) => patchTake(t.id, { selected: true }))}><Check className="h-4 w-4" />Select all</Button>}
      <ul className="mt-4 space-y-3">
        {takes.map((t) => {
          const ready = validSoloTake(t);
          const producer = t.beat.producer ?? BEATS.find((b) => b.id === t.beat.id)?.producer;
          const duration = t.edit ? t.edit.trimEnd - t.edit.trimStart : t.musicalDuration;
          return <li key={t.id} data-take-id={t.id} className="min-w-0 rounded-lg border border-border bg-surface p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <label className="flex min-h-11 items-center gap-3 text-sm"><Checkbox aria-label={`Select ${t.name}`} checked={ready && !!t.selected} disabled={!ready || running} onCheckedChange={(v) => patchTake(t.id, { selected: v === true })} />{t.video ? <Video className="h-4 w-4" /> : <Mic className="h-4 w-4" />}{t.video ? "Video" : "Audio"} · {durationLabel(duration)}</label>
              <span className="flex shrink-0 items-center gap-1.5">
                {t.saveState === "pending" && <Chip>Pending</Chip>}
                {t.saveState === "saving" && <Chip>Saving…</Chip>}
                {t.saveState === "failed" && <Chip>Failed</Chip>}
                {t.saved && <Chip>{t.saved.visibility === "public" ? "Posted" : "Saved"}</Chip>}
              </span>
            </div>
            <SoloNameField take={t} disabled={running} prefix="session-name" />
            <p className="mt-3 break-words [overflow-wrap:anywhere] text-sm text-muted-foreground">{t.beat.title}{producer && <span className="block text-xs">@{producer.replace(/^@+/, "")}</span>}</p>
            {!ready && <p role="alert" className="mt-2 text-xs text-primary">{t.error ?? "Recording unavailable"}</p>}
            {t.saveState === "failed" && t.saveError && <p role="alert" className="mt-2 text-xs text-primary">{t.saveError}</p>}
            <div className="mt-3 flex items-center justify-between gap-2">
              <Button variant="outline" className="h-11" disabled={!ready || running} onClick={() => open(t.id)}><Play className="h-4 w-4" />Review</Button>
              <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Discard ${t.name}`} title="Discard freestyle" disabled={running} onClick={() => setDiscardId(t.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </li>;
        })}
      </ul>
      {!takes.length && <p className="py-10 text-center text-sm text-muted-foreground">No recordings yet.</p>}
      <footer className="sticky bottom-0 -mx-5 mt-6 grid grid-cols-2 gap-3 bg-background px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:-mx-8 md:px-8">
        <Button variant="secondary" className="h-14 whitespace-normal rounded-full" disabled={running} onClick={() => { if (saveLock.current) return; engine.discardReview(); setError(null); setRetakeId(null); s.reset(); }}><Circle className="h-3 w-3 shrink-0" fill="currentColor" />Record another</Button>
        <Button variant="secondary" className="h-14 whitespace-normal rounded-full" disabled={running} onClick={() => finished ? askExit() : setFinished(true)}>{finished ? "Back to Home" : "Finish session"}</Button>
        <Button className="col-span-2 h-14 rounded-full" disabled={running || !selectedTakes.length} onClick={() => void startSave()}>
          {running ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : selectedTakes.length > 1 ? `Save all (${selectedTakes.length})` : "Save"}
        </Button>
        {failedCount > 0 && !running && <Button variant="outline" className="col-span-2 h-12 rounded-full" onClick={() => void startSave(true)}><RotateCcw className="h-4 w-4" />Retry failed ({failedCount})</Button>}
        <Button variant="ghost" className="col-span-2 h-11" disabled={running} onClick={askExit}><Trash2 className="h-4 w-4" />Discard session</Button>
      </footer>
    </div>
    {run && <div role="status" aria-live="polite" className="fixed inset-0 z-40 grid place-items-center bg-background/80 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-5">
        <p className="font-display text-lg font-bold tabular-nums">{takes.filter((t) => t.saveState === "saved").length} saved · {run.done} of {run.total} processed</p>
        <p className="mt-1 truncate text-sm text-muted-foreground">{run.current}</p>
        <div className="mt-4"><SoloSaveProgress phase={run.phase} progress={run.progress} /></div>
      </div>
    </div>}
    {leftover > 0 && <Modal onClose={() => setLeftover(0)}><div role="dialog" aria-modal="true" aria-label="Keep unselected freestyles?"><h2 className="font-display text-xl font-bold">Keep {leftover} unselected {leftover === 1 ? "freestyle" : "freestyles"}?</h2><p className="mt-2 text-sm text-muted-foreground">They aren't saved yet. Keep them in this session or discard them before going Home.</p><div className="mt-6 grid grid-cols-2 gap-3"><Button variant="secondary" className="h-12" onClick={() => setLeftover(0)}>Keep them</Button><Button className="h-12" onClick={() => { takes.filter((t) => !t.saved).forEach((t) => { clearSaveCache(t.id); removeTake(t.id); }); setLeftover(0); exit(); }}>Discard</Button></div></div></Modal>}
    {discardId && <Modal onClose={() => setDiscardId(null)}><div role="dialog" aria-modal="true" aria-label="Discard this freestyle?"><h2 className="font-display text-xl font-bold">Discard this freestyle?</h2><p className="mt-2 text-sm text-muted-foreground">Only this session recording will be removed. Saved files and published posts stay in your library.</p><div className="mt-6 grid grid-cols-2 gap-3"><Button variant="secondary" className="h-12" onClick={() => setDiscardId(null)}>Cancel</Button><Button className="h-12" onClick={discard}>Discard</Button></div></div></Modal>}
    {confirmExit && <Modal onClose={() => setConfirmExit(false)}><div role="dialog" aria-modal="true" aria-label="Discard session?"><h2 className="font-display text-xl font-bold">Discard {unsaved.length} unsaved {unsaved.length === 1 ? "freestyle" : "freestyles"}?</h2><p className="mt-2 text-sm text-muted-foreground">This discards the unsaved recordings in this session. Saved files and published posts stay in your library.</p><div className="mt-6 grid grid-cols-2 gap-3"><Button variant="secondary" className="h-12" onClick={() => setConfirmExit(false)}>Cancel</Button><Button className="h-12" onClick={exit}>Discard</Button></div></div></Modal>}
  </Screen>;
}
