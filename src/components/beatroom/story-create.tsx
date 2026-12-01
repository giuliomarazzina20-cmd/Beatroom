import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Pause, Play, Loader2, Music2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { MediaInfo } from "@/lib/dm-media-validation";
import { checkStoryMedia, STORY_BUCKET, type StoryAudience } from "@/lib/story-limits";
import { cleanupStories, confirmStory } from "@/lib/story-publish.functions";
import { inspectDmFile, uploadDmFile } from "./dm-media";
import { Avatar } from "./ui";
import { createPortal } from "react-dom";
import { StoryCapture } from "./story-capture";
import { StoryLayers } from "./story-canvas";
import { StoryTextEditor } from "./story-text-editor";
import { StoryBeatEditor } from "./story-beat-editor";
import { useStorySound } from "./story-sound";
import { emptyComposition, PHOTO_STORY_DURATION, type StoryComposition, type StoryOverlay } from "@/lib/story-composition";
import { BEATS } from "./data";
import { CloseFriendsScreen } from "./close-friends";
import { useStore } from "./store";

type Selection = { file: File; info: MediaInfo; url: string };
type Frozen = { id: string; selection: Selection; audience: StoryAudience; composition: StoryComposition; path?: string; cancelled: boolean; published?: boolean };
type Phase = "idle" | "preparing" | "uploading" | "publishing" | "cancelling" | "failed" | "done";
const ACCEPT = "image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/webm,.jpg,.jpeg,.png,.gif,.webp,.mp4,.m4v,.mov,.webm";

export function StoryCreateScreen({ active }: { active: boolean }) {
  const s = useStore();
  const uid = s.uid;
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [composition, setComposition] = useState<StoryComposition>(emptyComposition);
  const [tool, setTool] = useState<"text" | "beat" | null>(null);
  const [editing, setEditing] = useState<StoryOverlay | undefined>();
  const muted = false;
  const mediaTime = useRef(0);
  const friendHold = useRef<ReturnType<typeof setTimeout> | null>(null), friendLong = useRef(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [playing, setPlaying] = useState(false);
  const sound = useStorySound(composition.beat, active && playing && tool === null && !friendsOpen, muted, mediaTime);
  const [confirmExit, setConfirmExit] = useState(false);

  const frame = useRef<HTMLDivElement>(null), chooseSeq = useRef(0);
  const op = useRef<Frozen | null>(null), lock = useRef(false), abort = useRef<AbortController | null>(null), mounted = useRef(true), sel = useRef<Selection | null>(null);
  const busy = ["preparing", "uploading", "publishing", "cancelling"].includes(phase);
  const friends = useQuery({
    queryKey: ["close-friends-count", uid], enabled: !!uid,
    queryFn: async () => { const { count, error: e } = await supabase.from("close_friends").select("member_id", { count: "exact", head: true }).eq("owner_id", uid ?? ""); if (e) throw e; return count ?? 0; },
  });
  useEffect(() => { if (active) void friends.refetch(); else { video.current?.pause(); setPlaying(false); } }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  const discard = async () => {
    const o = op.current;
    if (!o?.path) return null;
    const { data, error: e } = await supabase.rpc("cancel_story", { _id: o.id });
    if (e) throw new Error("Couldn't confirm cancellation. Retry when connected.");
    if (data === "published") return "published" as const;
    await supabase.storage.from(STORY_BUCKET).remove([o.path]);
    return "cancelled" as const;
  };
  useEffect(() => {
    mounted.current = true;
    void cleanupStories().catch(() => {});
    return () => {
      mounted.current = false; abort.current?.abort();
      if (sel.current) URL.revokeObjectURL(sel.current.url);
      chooseSeq.current++;
      const o = op.current; if (o && !o.published) { o.cancelled = true; void discard().catch(() => {}); }
    };
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const clearSelection = () => { if (sel.current) URL.revokeObjectURL(sel.current.url); sel.current = null; setSelection(null); setPlaying(false); };
  const choose = async (file: File) => {
    if (lock.current || busy) return;
    const request = ++chooseSeq.current;
    setInspecting(true); setError(null);
    try {
      if (op.current) { await discard(); op.current = null; }
      if (file.type.startsWith("audio/")) throw new Error("Choose a photo or a video.");
      const info = await inspectDmFile(file);
      checkStoryMedia(info.kind, file.size, info.duration);
      if (!mounted.current || chooseSeq.current !== request) return;
      clearSelection(); setComposition(emptyComposition()); mediaTime.current = 0;
      const next = { file, info, url: URL.createObjectURL(file) };
      sel.current = next; setSelection(next); setPhase("idle");
    } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : "Couldn't open this file."); }
    finally { if (mounted.current && chooseSeq.current === request) setInspecting(false); }
  };
  const remove = async () => {
    if (busy) return;
    try { if (op.current) { const status = await discard(); if (status === "published") { s.toast("Story already published"); s.goTab("home"); return; } } op.current = null; clearSelection(); setComposition(emptyComposition()); setPhase("idle"); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't remove."); }
  };
  const publish = async (audience: StoryAudience) => {
    const selected = sel.current;
    if (lock.current || !selected || !uid) return;
    if (audience === "close_friends" && !friends.data) { setFriendsOpen(true); return; }
    video.current?.pause(); setPlaying(false);
    lock.current = true;
    // Retry reuses the same frozen operation; a different file or audience starts a new one.
    let o = op.current;
    if (o && (o.selection !== selected || o.audience !== audience || JSON.stringify(o.composition) !== JSON.stringify(composition))) {
      try { const status = await discard(); if (status === "published") { s.toast("Story already published"); s.goTab("home"); lock.current = false; return; } }
      catch { setError("Couldn't confirm the previous upload. Retry before changing publication."); lock.current = false; return; }
      o = null;
    }
    o = o ?? { id: crypto.randomUUID(), selection: selected, audience, composition: structuredClone(composition), cancelled: false };
    op.current = o; o.cancelled = false;
    const controller = new AbortController(); abort.current = controller;
    setError(null); setPhase("preparing"); setPercent(null);
    try {
      const { data: rows, error: e } = await supabase.rpc("prepare_story", { _id: o.id, _kind: selected.info.kind, _mime: selected.info.mime, _size: selected.file.size, _filename: selected.file.name, _ext: selected.info.ext, _audience: o.audience });
      const row = rows?.[0];
      if (e || !row) throw new Error(e?.message?.includes("Sign in") ? "Your session expired. Sign in again to retry." : "Couldn't prepare this story. Your file is kept; retry.");
      o.path = row.path;
      if (row.status === "cancelled") throw new Error("This upload was cancelled. Choose the file again.");
      if (row.status === "pending") {
        setPhase("uploading");
        try { await uploadDmFile(row.path, selected.file, selected.info.mime, controller.signal, (p) => mounted.current && setPercent(p), STORY_BUCKET); }
        catch (err) {
          // An existing object from an earlier attempt is verified by the server before publishing.
          const status = (err as { status?: number; body?: string }).status, body = (err as { body?: string }).body ?? "";
          if (!(status === 409 || (status === 400 && /exists|Duplicate/i.test(body)))) throw err;
        }
      }
      if (o.cancelled || !mounted.current) return;
      setPhase("publishing"); setPercent(null);
      await confirmStory({ data: { id: o.id, composition: o.composition } });
      o.published = true;
      if (!mounted.current) return;
      setPhase("done"); s.toast("Story published"); s.goTab("home");
      void client.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("stor") });
    } catch (e) {
      if (mounted.current && !o.cancelled) { setPhase("failed"); setError(e instanceof Error ? e.message : "Couldn't publish. Retry."); }
    } finally { lock.current = false; }
  };
  const cancel = async () => {
    const o = op.current; if (o) o.cancelled = true;
    abort.current?.abort(); setPhase("cancelling");
    try {
      const result = await discard();
      if (result === "published" && o) { await confirmStory({ data: { id: o.id, composition: o.composition } }); setPhase("done"); s.goTab("home"); return; }
      op.current = null; setPhase("idle"); setError(null);
    } catch (e) { setPhase("failed"); setError(e instanceof Error ? e.message : "Cancellation failed."); }
  };
  const back = () => { if (phase === "done" || (!selection && !busy)) s.pop(); else setConfirmExit(true); };
  const exitDiscard = async () => {
    setConfirmExit(false);
    if (busy) await cancel(); else await remove();
    if (op.current) return;
    s.pop();
  };
  const status = phase === "preparing" ? "Preparing…" : phase === "uploading" ? `Uploading…${percent !== null ? ` ${percent}%` : ""}` : phase === "publishing" ? "Publishing…" : phase === "cancelling" ? "Cancelling…" : null;
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => { if (viewport?.scale === 1 && frame.current) { frame.current.style.height = `${viewport.height}px`; frame.current.style.top = `${viewport.offsetTop}px`; } };
    update(); viewport?.addEventListener("resize", update); viewport?.addEventListener("scroll", update);
    return () => { viewport?.removeEventListener("resize", update); viewport?.removeEventListener("scroll", update); if (friendHold.current) clearTimeout(friendHold.current); };
  }, []);
  useEffect(() => {
    if (active) { s.setPlaying(false); document.querySelectorAll("audio,video").forEach(el => { if (el instanceof HTMLMediaElement) el.pause(); }); }
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const v = video.current; if (v) v.volume = composition.beat?.originalVolume ?? 1;
  }, [composition.beat?.originalVolume, selection]);
  useEffect(() => {
    if (!selection || selection.info.kind !== "photo" || !playing || tool || !active || friendsOpen) return;
    let frame = 0, last = performance.now();
    const tick = (now: number) => { if (document.visibilityState !== "visible") { setPlaying(false); return; } mediaTime.current += Math.min(250, now - last) / 1000; last = now; if (mediaTime.current >= PHOTO_STORY_DURATION) { mediaTime.current = PHOTO_STORY_DURATION; setPlaying(false); return; } frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [selection, playing, tool, active, friendsOpen]);
  const pause = () => { video.current?.pause(); setPlaying(false); };
  const togglePlayback = () => {
    if (playing) { pause(); return; }
    void sound.resume();
    if (selection?.info.kind === "video") { const v = video.current; if (v) { if (v.ended) { v.currentTime = 0; mediaTime.current = 0; } void v.play().catch(() => setError("Tap Play again to enable playback.")); } }
    else { if (mediaTime.current >= PHOTO_STORY_DURATION) mediaTime.current = 0; setPlaying(true); }
  };
  const canvasPreview = selection && (selection.info.kind === "photo" ? <img src={selection.url} alt="Story preview" className="h-full w-full object-contain" /> : <video src={selection.url} muted playsInline className="h-full w-full object-contain" />);
  const beat = composition.beat ? BEATS.find(b => b.id === `db:${composition.beat?.id}`) : null;

  return createPortal(<div ref={frame} data-story-create data-swipe-back-scope data-swipe-back-selector='button[aria-label="Close story creator"]' className="story-creator fixed inset-0 z-40 flex flex-col bg-background">
    <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void choose(f); }} />
    <header className={`z-20 flex shrink-0 items-center justify-between px-3 pb-2 pt-[max(12px,env(safe-area-inset-top))] ${tool ? "invisible" : ""}`}>
      <Button variant="ghost" size="icon" aria-label="Close story creator" onClick={back}><X /></Button>
      {selection && <div className="flex gap-1"><Button variant="ghost" size="icon" aria-label="Add story text" disabled={busy || composition.overlays.length >= 20} onClick={() => { pause(); setEditing(undefined); setTool("text"); }}>Aa</Button><Button variant="ghost" size="icon" aria-label="Add story beat" disabled={busy} onClick={() => { pause(); setTool("beat"); }}><Music2 /></Button></div>}
    </header>
    <main className="relative grid min-h-0 flex-1 place-items-center">
      <div className="story-canvas story-canvas-frame relative mx-auto overflow-hidden">
        {selection ? <>
          {selection.info.kind === "photo" ? <img src={selection.url} alt="Story preview" className="h-full w-full object-contain" /> : <video ref={video} src={selection.url} playsInline muted={muted} preload="auto" className="h-full w-full object-contain" onTimeUpdate={e => { mediaTime.current = e.currentTarget.currentTime; }} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />}
          <StoryLayers composition={composition} editable={!busy && !tool} onChange={setComposition} onEdit={o => { pause(); setEditing(o); setTool("text"); }} onBeat={() => { pause(); setTool("beat"); }} />
          {beat && !composition.beat?.artwork && <p className="pointer-events-none absolute inset-x-3 top-3 truncate rounded bg-background/70 px-2 py-1 text-xs">{beat.title} - {beat.producer}</p>}
        </> : <StoryCapture active={active && !selection} onFile={choose} onGallery={() => input.current?.click()} />}
      </div>
      {selection && <div className="absolute bottom-3 left-3 z-20 flex gap-2"><Button variant="secondary" size="icon" aria-label={playing ? "Pause story preview" : "Play story preview"} onClick={togglePlayback}>{playing ? <Pause /> : <Play />}</Button><Button variant="secondary" disabled={busy} onClick={() => setConfirmExit(true)}>Retake</Button></div>}
      {tool === "text" && <StoryTextEditor {...(editing ? { overlay: editing } : {})} onCancel={() => setTool(null)} onDone={o => { setComposition(c => ({ ...c, overlays: editing ? c.overlays.map(x => x.id === o.id ? o : x) : [...c.overlays, o].slice(0,20) })); setTool(null); }} onDelete={() => { if (editing) setComposition(c => ({ ...c, overlays: c.overlays.filter(o => o.id !== editing.id) })); setTool(null); }} />}
      {tool === "beat" && <StoryBeatEditor current={composition.beat} hasOriginal={selection?.info.kind === "video"} duration={selection?.info.duration ?? PHOTO_STORY_DURATION} preview={canvasPreview} onCancel={() => setTool(null)} onDone={beat => { setComposition(c => ({ ...c, beat })); mediaTime.current = 0; if (video.current) video.current.currentTime = 0; setTool(null); }} />}
    </main>
    {selection && <footer className={`z-20 shrink-0 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 ${tool ? "invisible" : ""}`}>
      {status && <p role="status" className="mb-2 flex items-center justify-center gap-2 text-xs"><Loader2 className="size-4 animate-spin" />{status}</p>}
      {(error || sound.error) && <p role="alert" className="mb-2 text-center text-xs text-destructive">{error ?? sound.error}</p>}
      <div className="flex gap-3">
        <Button className="h-12 min-w-0 flex-1 rounded-full" disabled={busy || inspecting} onClick={() => void publish("everyone")}><Avatar name={s.me.name} photo={s.me.photo} size={24} className="ring-0" />Your story</Button>
        <Button variant="secondary" className="story-close-friends h-12 min-w-0 flex-1 touch-none rounded-full" disabled={busy || inspecting} onContextMenu={e => e.preventDefault()} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); friendLong.current = false; friendHold.current = setTimeout(() => { friendLong.current = true; pause(); setFriendsOpen(true); }, 500); }} onPointerUp={() => { if (friendHold.current) clearTimeout(friendHold.current); }} onPointerCancel={() => { if (friendHold.current) clearTimeout(friendHold.current); friendLong.current = true; }} onClick={() => { if (!friendLong.current) void publish("close_friends"); }}><Lock className="size-4" />Close friends</Button>
      </div>
      {phase === "failed" && op.current && <Button variant="ghost" className="mt-2 w-full" onClick={() => { const audience = op.current?.audience; if (audience) void publish(audience); }}>Retry publication</Button>}
      {busy && phase !== "publishing" && phase !== "cancelling" && <Button variant="ghost" className="mt-2 w-full" onClick={() => void cancel()}>Cancel upload</Button>}
    </footer>}
    {!selection && (error || inspecting) && <p role={error ? "alert" : "status"} className="absolute inset-x-5 top-20 rounded-lg bg-background/90 p-3 text-center text-sm">{error ?? "Checking file…"}</p>}
    <Dialog open={confirmExit} onOpenChange={setConfirmExit}><DialogContent aria-describedby={undefined}><DialogTitle>Discard this story?</DialogTitle><div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => setConfirmExit(false)}>Keep editing</Button><Button variant="destructive" className="flex-1" onClick={() => { setConfirmExit(false); void remove(); }}>Retake</Button><Button variant="ghost" onClick={() => void exitDiscard()}>Exit</Button></div></DialogContent></Dialog>
    {friendsOpen && <div className="absolute inset-0 z-50 flex items-end bg-background/70"><div role="dialog" aria-label="Manage Close friends" className="w-full"><CloseFriendsScreen embedded onClose={() => { setFriendsOpen(false); void friends.refetch(); }} /></div></div>}
  </div>, document.body);
}
