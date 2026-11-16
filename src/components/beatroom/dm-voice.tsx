import { useEffect, useRef, useState } from "react";
import { Mic, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DM_VOICE_SECONDS } from "@/lib/dm-media-validation";
import { otherMicActive } from "./mic-registry";
import { useStore } from "./store";

type VoiceState = "idle" | "requesting" | "recording" | "finalizing";
const TYPES = [["audio/webm;codecs=opus", "webm"], ["audio/webm", "webm"], ["audio/mp4", "m4a"], ["audio/mp4;codecs=mp4a.40.2", "m4a"]] as const;

function micError(e: unknown) {
  const name = (e as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "Microphone access is off. Allow it in your browser or device settings, then try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone was found. Connect one and try again.";
  if (name === "NotReadableError" || name === "AbortError") return "Your microphone is busy in another app. Close it and try again.";
  return "Couldn't start the microphone. Try again.";
}

/** Captures one voice draft; hands a finalized File to the existing attachment pipeline. Owns only its own stream. */
export function useVoiceRecorder(key: string, onReady: (file: File, note: string | null) => void) {
  const s = useStore();
  const [state, setState] = useState<VoiceState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const gen = useRef(0), stream = useRef<MediaStream | null>(null), rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]), timer = useRef<number | null>(null), started = useRef(0), note = useRef<string | null>(null), discardOnStop = useRef(false);
  const release = () => {
    if (timer.current) { clearInterval(timer.current); timer.current = null; }
    stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null;
  };
  const abort = () => { gen.current++; discardOnStop.current = true; const r = rec.current; rec.current = null; if (r && r.state !== "inactive") { try { r.stop(); } catch { /* ignore */ } } release(); setState("idle"); setElapsed(0); };
  useEffect(() => () => abort(), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const stop = (reason: string | null = null) => {
    const r = rec.current; if (!r || r.state === "inactive") return;
    note.current = reason; setState("finalizing");
    try { r.stop(); } catch { release(); setState("idle"); setError("Recording failed. Try again."); }
  };
  const start = async () => {
    if (state !== "idle") return;
    setError(null);
    if (otherMicActive()) { setError("Finish your recording before recording a voice message."); return; }
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) { setError("Voice recording isn't supported in this browser."); return; }
    const type = TYPES.find(([m]) => MediaRecorder.isTypeSupported(m));
    if (!type) { setError("Voice recording isn't supported in this browser."); return; }
    const g = ++gen.current; setState("requesting");
    s.setPlaying(false);
    document.querySelectorAll<HTMLMediaElement>("audio,video").forEach((m) => m.pause());
    let media: MediaStream;
    try { media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }); }
    catch (e) { if (gen.current === g) { setState("idle"); setError(micError(e)); } return; }
    if (gen.current !== g) { media.getTracks().forEach((t) => t.stop()); return; } // cancelled while asking
    stream.current = media; chunks.current = []; note.current = null; discardOnStop.current = false;
    let r: MediaRecorder;
    try { r = new MediaRecorder(media, { mimeType: type[0] }); } catch { release(); setState("idle"); setError("Couldn't start recording. Try again."); return; }
    rec.current = r;
    r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
    r.onerror = () => stop("Recording was interrupted. You can listen to what was captured, then send or discard it.");
    r.onstart = () => { if (gen.current !== g) return; started.current = performance.now(); setState("recording"); setElapsed(0);
      timer.current = window.setInterval(() => { const t = (performance.now() - started.current) / 1000; setElapsed(t); if (t >= DM_VOICE_SECONDS) stop("Voice messages can be up to 5 minutes, so recording stopped."); }, 250); };
    r.onstop = () => {
      release(); rec.current = null;
      if (gen.current !== g || discardOnStop.current) return;
      const mime = (r.mimeType || type[0]).split(";")[0]!;
      const ext = mime === "audio/mp4" ? "m4a" : mime === "audio/webm" ? "webm" : null;
      const blob = new Blob(chunks.current, { type: mime }); chunks.current = [];
      setState("idle"); setElapsed(0);
      if (!ext) { setError("This browser recorded an unsupported format."); return; }
      if (!blob.size) { setError(note.current ? "The microphone stopped before any audio was captured. Try again." : "Nothing was recorded. Try again."); return; }
      onReady(new File([blob], `voice.${ext}`, { type: mime }), note.current);
    };
    media.getAudioTracks().forEach((t) => { t.onended = () => stop("Your microphone disconnected. You can listen to what was captured, then send or discard it."); });
    try { r.start(1000); } catch { release(); rec.current = null; setState("idle"); setError("Couldn't start recording. Try again."); }
  };
  return { state, elapsed, error, setError, start, stop: () => stop(null), cancel: abort };
}

const fmt = (t: number) => { const v = Math.floor(t); return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`; };

export function VoiceRecordButton({ voice, disabled }: { voice: ReturnType<typeof useVoiceRecorder>; disabled: boolean }) {
  return <Button variant="ghost" size="icon" disabled={disabled || voice.state !== "idle"} aria-label="Record voice message" title="Record voice message · up to 5 min" className="h-11 w-11 shrink-0" onClick={() => void voice.start()}><Mic className="h-5 w-5" /></Button>;
}

export function VoiceRecordingBar({ voice }: { voice: ReturnType<typeof useVoiceRecorder> }) {
  if (voice.state === "idle") return voice.error ? <p role="alert" className="mx-auto mb-2 max-w-2xl text-xs text-destructive">{voice.error}</p> : null;
  return <div className="mx-auto mb-2 flex max-w-2xl items-center gap-3 rounded-lg bg-surface p-2" role="status">
    {voice.state === "recording" && <span aria-hidden className="h-2.5 w-2.5 animate-pulse rounded-full bg-destructive" />}
    <p className="flex-1 text-sm">{voice.state === "requesting" ? "Waiting for microphone…" : voice.state === "finalizing" ? "Finishing…" : <>Recording… <span className="tabular-nums">{fmt(voice.elapsed)}</span></>}</p>
    <Button variant="ghost" size="sm" onClick={voice.cancel} disabled={voice.state === "finalizing"}><X className="mr-1 h-4 w-4" />Cancel</Button>
    <Button size="sm" onClick={voice.stop} disabled={voice.state !== "recording"}><Square className="mr-1 h-3.5 w-3.5" />Stop</Button>
  </div>;
}
