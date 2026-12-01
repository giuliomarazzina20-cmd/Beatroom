import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Paperclip, Pause, Play, X } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useRouter } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import { checkMediaSize, DM_MEDIA_BUCKET, DM_VOICE_MAX, DM_VOICE_SECONDS, identifyMedia, type MediaInfo } from "@/lib/dm-media-validation";
import { cleanupDmMedia, confirmDmMedia } from "@/lib/dm-media.functions";
import { useStore } from "./store";
import type { DmMessage } from "./dm";
import { classifyGesture } from "./stories";

export async function inspectDmFile(file: File): Promise<MediaInfo> {
  checkMediaSize(file.size);
  const format = identifyMedia(new Uint8Array(await file.slice(0, 512).arrayBuffer()), file.name, file.type);
  const url = URL.createObjectURL(file);
  try {
    if (format.kind === "photo") {
      const image = new Image(); image.src = url;
      await Promise.race([image.decode(), new Promise<never>((_, reject) => setTimeout(() => reject(new Error("This image can't be opened on this device.")), 12000))]);
      if (!image.naturalWidth || !image.naturalHeight) throw new Error("Invalid image.");
      return { ...format, width: image.naturalWidth, height: image.naturalHeight, duration: null };
    }
    if (format.kind === "voice") {
      if (file.size > DM_VOICE_MAX) throw new Error("This voice message is too large (max 10 MB).");
      const buffer = await file.arrayBuffer();
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx(); // own short-lived context: never closes a shared player context
      let decoded: number;
      try { decoded = (await ctx.decodeAudioData(buffer.slice(0))).duration; }
      catch { throw new Error("This recording couldn't be decoded. Record again."); }
      finally { void ctx.close(); }
      let duration = decoded;
      try {
        const { Input, BlobSource, ALL_FORMATS } = await import("mediabunny");
        const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
        try { const d = await input.computeDuration(); if (Number.isFinite(d) && d > 0) duration = d; } finally { input.dispose(); }
      } catch { /* decoded duration is authoritative enough */ }
      if (!Number.isFinite(duration) || duration < 0.3) throw new Error("This recording is too short. Record again.");
      if (duration > DM_VOICE_SECONDS + 1) throw new Error("Voice messages can be up to 5 minutes.");
      return { ...format, width: 0, height: 0, duration };
    }
    const video = document.createElement("video");
    try {
      const result = await new Promise<{ width: number; height: number; duration: number }>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("This video can't be played on this device. Choose another format.")), 15000);
        video.preload = "auto"; video.muted = true; video.playsInline = true;
        video.onerror = () => { clearTimeout(timer); reject(new Error("This video format isn't supported on this device.")); };
        video.onloadeddata = () => {
          clearTimeout(timer);
          if (!video.videoWidth || !video.videoHeight) { reject(new Error("Invalid video.")); return; }
          resolve({ width: video.videoWidth, height: video.videoHeight, duration: video.duration });
        };
        video.src = url;
      });
      if (!Number.isFinite(result.duration) || result.duration <= 0) {
        const { Input, BlobSource, ALL_FORMATS } = await import("mediabunny");
        const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
        try { result.duration = await input.computeDuration(); } finally { input.dispose(); }
      }
      if (!Number.isFinite(result.duration) || result.duration <= 0) throw new Error("Couldn't read video duration.");
      return { ...format, ...result };
    } finally { video.removeAttribute("src"); video.load(); }
  } finally { URL.revokeObjectURL(url); }
}

export async function uploadDmFile(path: string, file: File, mime: string, signal: AbortSignal, progress: (n: number) => void, bucket: string = DM_MEDIA_BUCKET) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Your session expired. Sign in again to retry.");
  if (signal.aborted) throw new Error("Upload cancelled.");
  await new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    const abort = () => x.abort(); signal.addEventListener("abort", abort, { once: true });
    const finish = (error?: Error) => { signal.removeEventListener("abort", abort); if (error) reject(error); else resolve(); };
    x.open("POST", `${import.meta.env['VITE_SUPABASE_URL']}/storage/v1/object/${bucket}/${path}`);
    x.setRequestHeader("Authorization", `Bearer ${token}`);
    x.setRequestHeader("apikey", import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'] as string);
    x.setRequestHeader("Content-Type", mime); x.setRequestHeader("x-upsert", "false");
    x.upload.onprogress = (e) => { if (e.lengthComputable) progress(Math.floor(e.loaded / e.total * 100)); };
    x.onload = () => finish(x.status >= 200 && x.status < 300 ? undefined : Object.assign(new Error(`Upload failed (${x.status}). Retry.`), { status: x.status, body: x.responseText }));
    x.onerror = () => finish(new Error("Connection lost. Your file is still here; retry."));
    x.onabort = () => finish(new Error("Upload cancelled."));
    x.timeout = 180000; x.ontimeout = () => finish(new Error("Upload timed out. Retry restarts an incomplete transfer."));
    x.send(file);
  });
}

type Selection = { file: File; info: MediaInfo; url: string };
type Operation = { id: string; path?: string; body: string; cancelled: boolean };
type Phase = "idle" | "preparing" | "uploading" | "sending" | "failed" | "cancelling";

export function useDmAttachment(uid: string, to: string, onSent: (m: DmMessage) => void) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const op = useRef<Operation | null>(null), lock = useRef(false), controller = useRef<AbortController | null>(null);
  const generation = useRef(0), selectionRef = useRef<Selection | null>(null);
  const mounted = useRef(true);
  const busy = ["preparing", "uploading", "sending", "cancelling"].includes(phase);
  const discard = async () => {
    const operation = op.current;
    if (operation?.path) {
      const { data, error: e } = await supabase.rpc("cancel_dm_media", { _id: operation.id });
      if (e) throw new Error("Couldn't confirm cancellation. Retry when connected.");
      if (data === "sent") {
        const { data: m } = await supabase.from("dm_messages").select("*").eq("id", operation.id).single();
        if (m && mounted.current) onSent(m);
        return;
      }
      await supabase.storage.from(DM_MEDIA_BUCKET).remove([operation.path]);
    }
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false; generation.current++; controller.current?.abort();
      if (selectionRef.current) URL.revokeObjectURL(selectionRef.current.url);
      if (op.current) { op.current.cancelled = true; void discard().catch(() => {}); }
    };
  }, [uid, to]); // eslint-disable-line react-hooks/exhaustive-deps
  const clearLocal = () => {
    if (selectionRef.current) URL.revokeObjectURL(selectionRef.current.url);
    selectionRef.current = null; op.current = null;
    setSelection(null); setPhase("idle"); setPercent(null); setError(null);
  };
  const remove = async () => {
    if (lock.current) return;
    try { await discard(); clearLocal(); } catch (e) { setError(e instanceof Error ? e.message : "Couldn't remove this attachment."); }
  };
  const choose = async (file: File) => {
    if (lock.current) return;
    void cleanupDmMedia().catch(() => {});
    const g = ++generation.current; lock.current = true; setPhase("preparing"); setError(null);
    try {
      await discard();
      const info = await inspectDmFile(file);
      if (!mounted.current || generation.current !== g) return;
      if (selectionRef.current) URL.revokeObjectURL(selectionRef.current.url);
      const next = { file, info, url: URL.createObjectURL(file) };
      selectionRef.current = next; op.current = null; setSelection(next); setPhase("idle");
    } catch (e) { if (mounted.current) { setError(e instanceof Error ? e.message : "Couldn't open this file."); setPhase("idle"); } }
    finally { lock.current = false; }
  };
  const send = async (body: string) => {
    const selected = selectionRef.current;
    if (lock.current || !selected || !uid || uid === to) return;
    lock.current = true; const g = generation.current;
    const operation = op.current ?? { id: crypto.randomUUID(), body, cancelled: false }; op.current = operation;
    operation.cancelled = false;
    const abort = new AbortController(); controller.current = abort;
    setError(null); setPhase("preparing"); setPercent(null);
    try {
      const { data: prepared, error: e } = await supabase.rpc("prepare_dm_media", { _to: to, _id: operation.id, _kind: selected.info.kind, _mime: selected.info.mime, _size: selected.file.size, _filename: selected.file.name, _ext: selected.info.ext, _body: operation.body });
      const row = prepared?.[0];
      if (e || !row) throw new Error("Couldn't prepare this message. Your attachment and text are retained.");
      operation.path = row.path;
      if (operation.cancelled || !mounted.current || generation.current !== g) { await discard(); if (mounted.current && generation.current === g) clearLocal(); return; }
      if (row.status === "cancelled") throw new Error("This upload was cancelled. Remove the attachment and choose it again.");
      if (row.status !== "sent") {
        const { data: info } = await supabase.storage.from(DM_MEDIA_BUCKET).info(row.path);
        if (!info || Number(info.size) !== selected.file.size || info.contentType !== selected.info.mime) {
          setPhase("uploading");
          await uploadDmFile(row.path, selected.file, selected.info.mime, abort.signal, (p) => { if (mounted.current) setPercent(p); });
        }
      }
      if (operation.cancelled || !mounted.current || generation.current !== g) { await discard(); if (mounted.current && generation.current === g) clearLocal(); return; }
      setPhase("sending");
      const message = await confirmDmMedia({ data: { id: operation.id } });
      if (mounted.current && generation.current === g) { onSent(message); clearLocal(); }
      else { selectionRef.current = null; }
      op.current = null;
    } catch (e) {
      if (operation.cancelled || !mounted.current) { try { await discard(); if (mounted.current) clearLocal(); } catch { if (mounted.current) { setPhase("failed"); setError("Cancellation wasn't confirmed. Retry Cancel when connected."); } } }
      else if (mounted.current) { setPhase("failed"); setError(e instanceof Error ? e.message : "Couldn't send. Retry."); }
    } finally { lock.current = false; }
  };
  const cancel = async () => {
    if (op.current) op.current.cancelled = true;
    controller.current?.abort(); setPhase("cancelling");
    try { await discard(); if (!lock.current) clearLocal(); }
    catch (e) { setError(e instanceof Error ? e.message : "Cancellation failed."); setPhase("failed"); }
  };
  return { selection, phase, percent, error, busy, choose, remove, send, cancel, retrying: phase === "failed" };
}

export function DmAttachmentPicker({ attachment }: { attachment: ReturnType<typeof useDmAttachment> }) {
  const input = useRef<HTMLInputElement>(null);
  return <>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/webm,.jpg,.jpeg,.png,.gif,.webp,.mp4,.m4v,.mov,.webm" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void attachment.choose(file); }} />
    <Button variant="ghost" size="icon" disabled={attachment.busy} aria-label="Attach photo or video" title="Attach photo or video · up to 200 MB" className="h-11 w-10 shrink-0 rounded-full" onClick={() => input.current?.click()}><Paperclip className="h-5 w-5" /></Button>
  </>;
}

export function DmAttachmentPreview({ attachment }: { attachment: ReturnType<typeof useDmAttachment> }) {
  const selected = attachment.selection;
  return <div className="mx-auto max-w-2xl">
    {selected && <div className="mb-2 flex items-center gap-3 rounded-lg bg-surface p-2">
      {selected.info.kind === "voice" ? <VoicePlayer src={selected.url} duration={selected.info.duration} label="Voice message preview" /> : selected.info.kind === "photo" ? <img src={selected.url} alt="Selected photo" className="h-24 w-24 shrink-0 rounded-md object-contain" /> : <video src={selected.url} muted playsInline preload="metadata" className="h-24 w-24 shrink-0 rounded-md object-contain" />}
      <div className="min-w-0 flex-1 text-xs">{selected.info.kind !== "voice" && <><p className="truncate font-semibold">{selected.file.name}</p><p className="mt-1 text-muted-foreground">{(selected.file.size / 1048576).toFixed(1)} MB{selected.info.duration ? ` · ${Math.ceil(selected.info.duration)}s` : ""}</p></>}
        {attachment.busy && <p role="status" className="mt-2">{attachment.phase === "uploading" ? `Uploading…${attachment.percent !== null ? ` ${attachment.percent}%` : ""}` : attachment.phase === "sending" ? "Sending…" : attachment.phase === "cancelling" ? "Cancelling…" : "Preparing…"}</p>}
        {attachment.phase === "uploading" && attachment.percent !== null && <progress aria-label="File upload" value={attachment.percent} max={100} className="mt-1 h-2 w-full accent-primary" />}
      </div>
      {attachment.busy ? <Button variant="ghost" size="sm" disabled={attachment.phase === "cancelling"} onClick={() => void attachment.cancel()}>Cancel</Button> : selected.info.kind === "voice" ? <Button variant="ghost" size="sm" onClick={() => void attachment.remove()}>Discard</Button> : <Button variant="ghost" size="icon" aria-label="Remove attachment" onClick={() => void attachment.remove()}><X className="h-4 w-4" /></Button>}
    </div>}
    {attachment.error && <p role="alert" className="mb-2 text-xs text-destructive">{attachment.error}</p>}
    {((selected && selected.info.kind !== "voice") || (!selected && attachment.error)) && <p className="mb-2 text-[11px] text-muted-foreground">JPEG, PNG, GIF, WebP · playable MP4, MOV, WebM · up to 200 MB. Unsent attachments are lost on refresh.</p>}
  </div>;
}

/** Photo-only presentation: native pinch remains available; a multi-pointer/zoomed gesture never dismisses. */
export function DmPhotoViewer({ url, onClose, onError }: { url: string; onClose: () => void; onError: () => void }) {
  const router = useRouter();
  const returnFocus = useRef(document.activeElement);
  const scrollPositions = useRef(Array.from(document.querySelectorAll<HTMLElement>("body *")).filter(el => el.scrollTop > 0).map(el => ({ el, top: el.scrollTop })));
  const image = useRef<HTMLDivElement>(null), backdrop = useRef<HTMLDivElement>(null);
  const points = useRef(new Set<number>());
  const gesture = useRef<{ id: number; x: number; y: number; time: number; axis: "x" | "y" | null } | null>(null);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const historyId = useRef<string | null>(null), closing = useRef(false);
  useEffect(() => {
    const id = crypto.randomUUID(); historyId.current = id;
    // Same-URL overlay entry must not invalidate the mounted route or chat scroll.
    const ignored = router.history._ignoreSubscribers ?? false;
    router.history._ignoreSubscribers = true;
    try { window.history.pushState({ ...window.history.state, dmPhotoViewer: id }, ""); }
    finally { router.history._ignoreSubscribers = ignored; }
    const back = (event: PopStateEvent) => { event.stopImmediatePropagation(); closing.current = true; closeRef.current(); };
    window.addEventListener("popstate", back, true);
    return () => {
      window.removeEventListener("popstate", back, true);
      if (window.history.state?.dmPhotoViewer === id) {
        const state = { ...window.history.state }; delete state.dmPhotoViewer;
        const previous = router.history._ignoreSubscribers ?? false; router.history._ignoreSubscribers = true;
        try { window.history.replaceState(state, ""); } finally { router.history._ignoreSubscribers = previous; }
      }
    };
  }, [router]);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    if (window.history.state?.dmPhotoViewer === historyId.current) window.history.back();
    else closeRef.current();
  };
  const reset = () => {
    gesture.current = null;
    if (image.current) { image.current.style.transition = ""; image.current.style.transform = ""; }
    if (backdrop.current) { backdrop.current.style.transition = ""; backdrop.current.style.opacity = ""; }
  };
  const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;
  return <Dialog open onOpenChange={(value) => { if (!value) close(); }}>
    <DialogPortal>
      <DialogOverlay className="bg-transparent" />
      <DialogPrimitive.Content aria-describedby={undefined} className="dm-photo-viewer fixed inset-0 z-50 overflow-hidden outline-none" onCloseAutoFocus={(e) => {
        e.preventDefault();
        if (returnFocus.current instanceof HTMLElement) returnFocus.current.focus({ preventScroll: true });
        scrollPositions.current.forEach(({ el, top }) => { if (el.isConnected) el.scrollTop = top; });
      }} onEscapeKeyDown={(e) => { e.preventDefault(); close(); }}>
        <DialogTitle className="sr-only">Shared photo</DialogTitle>
        <div ref={backdrop} className="dm-photo-backdrop absolute inset-0 bg-background" />
        <div className="dm-photo-stage absolute inset-0 flex items-center justify-center" onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          points.current.add(e.pointerId);
          if (points.current.size !== 1 || zoomed()) { reset(); return; }
          gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, time: performance.now(), axis: null };
          e.currentTarget.setPointerCapture(e.pointerId);
        }} onPointerMove={(e) => {
          const g = gesture.current;
          if (!g || g.id !== e.pointerId || points.current.size !== 1) return;
          if (zoomed()) { reset(); return; }
          const dx = e.clientX - g.x, dy = e.clientY - g.y;
          if (!g.axis && Math.hypot(dx, dy) > 10) g.axis = Math.abs(dy) > Math.abs(dx) ? "y" : "x";
          if (g.axis !== "y" || dy <= 0) return;
          if (image.current) { image.current.style.transition = "none"; image.current.style.transform = `translate(${dx * 0.2}px, ${dy}px)`; }
          if (backdrop.current) { backdrop.current.style.transition = "none"; backdrop.current.style.opacity = String(Math.max(0.15, 1 - dy / 450)); }
        }} onPointerUp={(e) => {
          points.current.delete(e.pointerId);
          const g = gesture.current;
          if (!g || g.id !== e.pointerId) return;
          const dx = e.clientX - g.x, dy = e.clientY - g.y;
          const ms = performance.now() - g.time;
          if (!zoomed() && g.axis === "y" && (classifyGesture(dx, dy, ms) === "close" || (dy > 45 && dy > Math.abs(dx) && dy / Math.max(1, ms) > 0.65))) close();
          else reset();
        }} onPointerCancel={(e) => { points.current.delete(e.pointerId); reset(); }} onLostPointerCapture={(e) => { points.current.delete(e.pointerId); if (gesture.current?.id === e.pointerId) reset(); }}>
          <div ref={image} className="dm-photo-image flex h-full w-full items-center justify-center">
            <img src={url} alt="Shared photo enlarged" onError={onError} draggable={false} className="block max-h-full max-w-full select-none object-contain" />
          </div>
        </div>
        <Button data-swipe-back variant="secondary" size="icon" className="dm-photo-back absolute h-11 w-11 rounded-full" aria-label="Back to conversation" title="Back to conversation" onClick={close}><ArrowLeft className="h-5 w-5" /></Button>
      </DialogPrimitive.Content>
    </DialogPortal>
  </Dialog>;
}

export function DmMediaMessage({ message }: { message: DmMessage }) {
  const s = useStore(); const target = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false), [url, setUrl] = useState<string | null>(null), [error, setError] = useState(false), [open, setOpen] = useState(false);
  const refreshing = useRef(false);
  const [intrinsic, setIntrinsic] = useState<number | null>(null);
  useEffect(() => {
    const element = target.current; if (!element) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) { setVisible(true); observer.disconnect(); } }, { rootMargin: "200px" });
    observer.observe(element); return () => observer.disconnect();
  }, []);
  const refresh = async () => {
    if (!message.media_path || refreshing.current) return;
    refreshing.current = true; setError(false);
    const { data, error: e } = await supabase.storage.from(DM_MEDIA_BUCKET).createSignedUrl(message.media_path, 300);
    setUrl(data?.signedUrl ?? null); setError(!!e || !data); refreshing.current = false;
  };
  useEffect(() => { if (visible) void refresh(); }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const expiredRetry = useRef(false);
  const mediaError = () => { if (!expiredRetry.current) { expiredRetry.current = true; void refresh(); } else setError(true); };
  const playing = (el: HTMLVideoElement) => {
    s.setPlaying(false);
    document.querySelectorAll<HTMLMediaElement>("audio,video").forEach((other) => { if (other !== el) other.pause(); });
  };
  const visual = message.kind === "photo" || message.kind === "video";
  const w = message.media_width ?? 0, h = message.media_height ?? 0;
  const ratio = message.kind === "photo" ? intrinsic ?? (w > 0 && h > 0 ? w / h : 0.8) : w > 0 && h > 0 ? Math.min(Math.max(w / h, 0.5), 2) : 0.8;
  if (visual) return <div ref={target} className="relative overflow-hidden rounded-2xl bg-surface" style={{ width: `min(15rem, 68vw, calc(22rem * ${ratio}))`, aspectRatio: String(ratio) }}>
    {error ? <div className="flex h-full flex-col items-center justify-center gap-2 p-2 text-center text-xs text-muted-foreground"><p>Media unavailable</p><Button variant="outline" size="sm" onClick={() => { expiredRetry.current = false; void refresh(); }}>Retry</Button></div>
      : !url ? <div role="status" aria-label="Loading attachment" className="h-full w-full animate-pulse" />
      : message.kind === "photo" ? <Button type="button" variant="ghost" className="block h-full w-full rounded-none p-0 hover:bg-transparent" aria-label="Open photo" onClick={() => setOpen(true)}><img src={url} alt="Shared photo" loading="lazy" onLoad={(e) => { const img = e.currentTarget; if (img.naturalWidth && img.naturalHeight) setIntrinsic(img.naturalWidth / img.naturalHeight); }} onError={mediaError} className="h-full w-full object-contain" /></Button>
      : <video src={url} controls playsInline preload="metadata" onPlay={(e) => playing(e.currentTarget)} onError={mediaError} className="h-full w-full bg-background object-contain" />}
    {open && url && <DmPhotoViewer url={url} onClose={() => setOpen(false)} onError={mediaError} />}
  </div>;
  return <div ref={target} className="relative my-0.5 w-full overflow-hidden">
    {error ? <div className={`flex ${message.kind === "voice" ? "h-16" : "h-40"} flex-col items-center justify-center gap-2 text-xs`}><p>Media unavailable</p><Button variant="outline" size="sm" onClick={() => { expiredRetry.current = false; void refresh(); }}>Retry</Button></div>
      : !url ? <div role="status" aria-label="Loading attachment" className={`${message.kind === "voice" ? "h-14" : "h-40"} animate-pulse bg-surface`} />
      : message.kind === "voice" ? <div className="p-2"><VoicePlayer src={url} duration={message.media_duration ?? null} label="Voice message" onError={mediaError} /></div>
      : message.kind === "photo" ? <Button variant="ghost" className="block h-48 w-full p-0" aria-label="Open photo" onClick={() => setOpen(true)}><img src={url} alt="Shared photo" loading="lazy" onError={mediaError} className="h-full w-full object-contain" /></Button>
      : <><video src={url} controls playsInline preload="metadata" onPlay={(e) => playing(e.currentTarget)} onError={mediaError} className="h-48 w-full object-contain" />{message.media_duration && <p className="px-2 py-1 text-[10px] text-muted-foreground">{Math.ceil(message.media_duration)}s</p>}</>}
    {open && url && <DmPhotoViewer url={url} onClose={() => setOpen(false)} onError={mediaError} />}
  </div>;
}

const fmt = (t: number) => { const v = Math.max(0, Math.floor(t)); return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`; };
/** Compact voice player: user-started only; pauses every other app sound before playing. */
export function VoicePlayer({ src, duration, label, onError }: { src: string; duration: number | null; label: string; onError?: () => void }) {
  const s = useStore(); const el = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false), [pos, setPos] = useState(0), [len, setLen] = useState(duration ?? 0);
  const toggle = () => {
    const a = el.current; if (!a) return;
    if (!a.paused) { a.pause(); return; }
    s.setPlaying(false);
    document.querySelectorAll<HTMLMediaElement>("audio,video").forEach((o) => { if (o !== a) o.pause(); });
    void a.play().catch(() => setPlaying(false));
  };
  useEffect(() => { setPlaying(false); setPos(0); }, [src]);
  return <div className="flex w-full min-w-0 items-center gap-2">
    <audio ref={el} src={src} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setPos(0); }}
      onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setLen(d); }} onError={() => { setPlaying(false); onError?.(); }} />
    <Button type="button" size="icon" variant="secondary" className="h-10 w-10 shrink-0 rounded-full" aria-label={playing ? `Pause ${label.toLowerCase()}` : `Play ${label.toLowerCase()}`} onClick={toggle}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button>
    <input type="range" min={0} max={len || 0} step={0.05} value={Math.min(pos, len || 0)} aria-label={`${label} position`} aria-valuetext={`${fmt(pos)} of ${fmt(len)}`}
      onChange={(e) => { const a = el.current; const t = Number(e.target.value); if (a) a.currentTime = t; setPos(t); }} className="h-2 min-w-0 flex-1 accent-primary" />
    <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{playing || pos ? fmt(pos) : fmt(len)}</span>
  </div>;
}
