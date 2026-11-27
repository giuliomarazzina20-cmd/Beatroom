import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, RefreshCw, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CAPTURE_HOLD_MS, CAPTURE_MAX_SECONDS, captureMime } from "@/lib/story-composition";
import { CAM_MSG, camHelp, useCamera } from "./camera";
import { otherMicActive, registerMicOwner } from "./mic-registry";

export function StoryCapture({ active, onFile, onGallery }: { active: boolean; onFile: (file: File) => Promise<void>; onGallery: () => void }) {
  const mic = useRef<MediaStream | null>(null);
  const blocked = otherMicActive(mic.current);
  const cam = useCamera(active && !blocked);
  const preview = useRef<HTMLVideoElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null), limit = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressed = useRef(false), longPress = useRef(false), generation = useRef(0), alive = useRef(true), captureLock = useRef(false);
  const [recording, setRecording] = useState(false), [elapsed, setElapsed] = useState(0), [processing, setProcessing] = useState(false), [error, setError] = useState<string | null>(null);
  useEffect(() => { if (preview.current) { preview.current.srcObject = cam.stream; if (cam.stream) void preview.current.play().catch(() => {}); } }, [cam.stream]);
  const stop = () => { pressed.current = false; generation.current++; if (hold.current) clearTimeout(hold.current); if (limit.current) clearTimeout(limit.current); if (recorder.current?.state === "recording") recorder.current.stop(); else mic.current?.getTracks().forEach(t => t.stop()); };
  useEffect(() => {
    alive.current = true;
    const interrupt = () => { if (document.visibilityState !== "visible") stop(); };
    document.addEventListener("visibilitychange", interrupt); window.addEventListener("pagehide", stop);
    return () => { alive.current = false; stop(); document.removeEventListener("visibilitychange", interrupt); window.removeEventListener("pagehide", stop); };
  }, []);
  useEffect(() => { if (!active) stop(); }, [active]);
  const photo = async () => {
    const v = preview.current;
    if (!v?.videoWidth || captureLock.current) return;
    captureLock.current = true; setProcessing(true);
    try {
      const canvas = document.createElement("canvas"); canvas.width = v.videoWidth; canvas.height = v.videoHeight;
      const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("Photo capture isn't supported.");
      ctx.drawImage(v, 0, 0);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error("Couldn't capture this photo.")), "image/jpeg", .94));
      if (alive.current) await onFile(new File([blob], `story-${Date.now()}.jpg`, { type: "image/jpeg" }));
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : "Couldn't capture photo."); }
    finally { captureLock.current = false; if (alive.current) setProcessing(false); }
  };
  const record = async () => {
    if (!cam.stream || captureLock.current || !pressed.current) return;
    longPress.current = true;
    if (typeof MediaRecorder === "undefined") { setError("Video recording isn't supported. Choose a video from your gallery."); return; }
    const mime = captureMime(m => MediaRecorder.isTypeSupported(m));
    if (!mime) { setError("No supported video recording format. Choose a video from your gallery."); return; }
    const request = ++generation.current;
    let audio: MediaStream | null = null;
    try { audio = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }); }
    catch { if (alive.current) setError("Microphone unavailable: this video will have no original audio. You can still add a beat."); }
    if (!alive.current || !pressed.current || generation.current !== request) { audio?.getTracks().forEach(t => t.stop()); return; }
    mic.current = audio; if (audio) registerMicOwner(audio);
    const stream = new MediaStream([...cam.stream.getVideoTracks(), ...(audio?.getAudioTracks() ?? [])]);
    const chunks: Blob[] = [];
    let r: MediaRecorder;
    try { r = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4000000 }); }
    catch { audio?.getTracks().forEach(t => t.stop()); setError("Couldn't start video recording. Retry or choose a video."); return; }
    recorder.current = r; captureLock.current = true;
    r.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    r.onerror = () => { setError("Recording interrupted. Recovering the captured video…"); stop(); };
    const started = performance.now();
    const clock = setInterval(() => { if (alive.current) setElapsed(Math.min(CAPTURE_MAX_SECONDS, (performance.now() - started) / 1000)); }, 50);
    r.onstop = () => {
      clearInterval(clock); if (limit.current) clearTimeout(limit.current); audio?.getTracks().forEach(t => t.stop()); mic.current = null; recorder.current = null;
      if (!alive.current) { captureLock.current = false; return; }
      setRecording(false); setProcessing(true);
      const type = mime.split(";")[0] ?? "video/webm";
      const file = new File(chunks, `story-${Date.now()}.${type === "video/mp4" ? "mp4" : "webm"}`, { type });
      void onFile(file).catch(e => setError(e instanceof Error ? e.message : "Couldn't recover this recording.")).finally(() => { captureLock.current = false; if (alive.current) setProcessing(false); });
    };
    r.start(100); setElapsed(0); setRecording(true);
    limit.current = setTimeout(stop, CAPTURE_MAX_SECONDS * 1000);
  };
  return <div className="absolute inset-0 flex flex-col items-center justify-center">
    <video ref={preview} muted playsInline autoPlay className="h-full w-full object-contain" aria-label="Live story camera" />
    {(blocked || cam.error) && <div role="alert" className="absolute inset-x-5 top-1/3 space-y-3 rounded-lg bg-surface p-5 text-center"><p>{blocked ? "Finish your recording or call before opening the story camera." : CAM_MSG[cam.error ?? "unknown"]}</p>{!blocked && <><p className="text-xs text-muted-foreground">{camHelp()}</p><Button variant="secondary" onClick={cam.retry}>Retry camera</Button></>}<Button variant="outline" onClick={onGallery}>Choose from gallery</Button></div>}
    {error && <p role="alert" className="absolute inset-x-4 bottom-36 rounded-lg bg-background/80 p-3 text-center text-xs">{error}</p>}
    <div className="absolute inset-x-0 bottom-0 flex items-center justify-around px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-6">
      <Button variant="ghost" size="icon" aria-label="Choose photo or video" disabled={recording || processing} onClick={onGallery}><ImagePlus className="size-6" /></Button>
      <div className="relative grid size-24 place-items-center">
        <svg aria-hidden viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full -rotate-90"><circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" strokeWidth="4" className="text-foreground/60" /><circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" strokeWidth="5" strokeDasharray="282.743" strokeDashoffset={282.743 * (1 - elapsed / CAPTURE_MAX_SECONDS)} className={recording ? "text-primary" : "invisible"} /></svg>
        <Button aria-label={recording ? "Stop story recording" : "Capture photo or hold for video"} disabled={!cam.stream || processing || cam.switching} className="size-[76px] touch-none rounded-full bg-foreground p-0 text-background hover:bg-foreground/90 [&_svg]:size-7"
          onContextMenu={e => e.preventDefault()}
          onPointerDown={e => { if (recording) { stop(); return; } e.currentTarget.setPointerCapture(e.pointerId); pressed.current = true; longPress.current = false; setError(null); hold.current = setTimeout(() => void record(), CAPTURE_HOLD_MS); }}
          onPointerUp={() => { const takePhoto = pressed.current && !longPress.current; stop(); if (takePhoto) void photo(); }}
          onPointerCancel={stop}
          onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (recording) stop(); else void photo(); } }}>
          {processing ? <Loader2 className="animate-spin" /> : recording ? <Square className="fill-primary text-primary" /> : <Camera />}
        </Button>
      </div>
      <Button variant="ghost" size="icon" aria-label="Switch story camera" disabled={!cam.stream || recording || processing || cam.switching} onClick={() => void cam.flip()}><RefreshCw className={cam.switching ? "animate-spin" : ""} /></Button>
    </div>
    {recording && <p role="status" className="absolute bottom-32 rounded-full bg-background/80 px-3 py-1 text-sm tabular-nums">{elapsed.toFixed(1)} / {CAPTURE_MAX_SECONDS}s</p>}
  </div>;
}