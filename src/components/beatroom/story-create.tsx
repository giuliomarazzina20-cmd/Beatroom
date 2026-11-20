import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Lock, Globe2, Pause, Play, Trash2, RefreshCw, Loader2, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { MediaInfo } from "@/lib/dm-media-validation";
import { checkStoryMedia, STORY_BUCKET, type StoryAudience } from "@/lib/story-limits";
import { cleanupStories, confirmStory } from "@/lib/story-publish.functions";
import { inspectDmFile, uploadDmFile } from "./dm-media";
import { Screen } from "./ui";
import { useStore } from "./store";

type Selection = { file: File; info: MediaInfo; url: string };
type Frozen = { id: string; selection: Selection; audience: StoryAudience; path?: string; cancelled: boolean };
type Phase = "idle" | "preparing" | "uploading" | "publishing" | "cancelling" | "failed" | "done";
type Published = { id: string; audience: string; published_at: string | null; expires_at: string | null };
const ACCEPT = "image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/webm,.jpg,.jpeg,.png,.gif,.webp,.mp4,.m4v,.mov,.webm";

export function StoryCreateScreen({ active }: { active: boolean }) {
  const s = useStore();
  const uid = s.uid;
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [audience, setAudience] = useState<StoryAudience | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [published, setPublished] = useState<Published | null>(null);
  const op = useRef<Frozen | null>(null), lock = useRef(false), abort = useRef<AbortController | null>(null), mounted = useRef(true), sel = useRef<Selection | null>(null);
  const busy = ["preparing", "uploading", "publishing", "cancelling"].includes(phase);
  const friends = useQuery({
    queryKey: ["close-friends-count", uid], enabled: !!uid,
    queryFn: async () => { const { count, error: e } = await supabase.from("close_friends").select("member_id", { count: "exact", head: true }).eq("owner_id", uid ?? ""); if (e) throw e; return count ?? 0; },
  });
  useEffect(() => { if (active) void friends.refetch(); else video.current?.pause(); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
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
      const o = op.current; if (o && phase !== "done") { o.cancelled = true; void discard().catch(() => {}); }
    };
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const clearSelection = () => { if (sel.current) URL.revokeObjectURL(sel.current.url); sel.current = null; setSelection(null); setPlaying(false); };
  const choose = async (file: File) => {
    if (lock.current || busy) return;
    setInspecting(true); setError(null);
    try {
      if (op.current) { await discard(); op.current = null; }
      if (file.type.startsWith("audio/")) throw new Error("Choose a photo or a video.");
      const info = await inspectDmFile(file);
      checkStoryMedia(info.kind, file.size, info.duration);
      if (!mounted.current) return;
      clearSelection();
      const next = { file, info, url: URL.createObjectURL(file) };
      sel.current = next; setSelection(next); setPhase("idle");
    } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : "Couldn't open this file."); }
    finally { if (mounted.current) setInspecting(false); }
  };
  const remove = async () => {
    if (busy) return;
    try { if (op.current) await discard(); op.current = null; clearSelection(); setPhase("idle"); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't remove."); }
  };
  const publish = async () => {
    const selected = sel.current;
    if (lock.current || !selected || !audience || !uid) return;
    lock.current = true;
    // Retry reuses the same frozen operation; a different file or audience starts a new one.
    let o = op.current;
    if (o && (o.selection !== selected || o.audience !== audience)) { try { await discard(); } catch { /* new op either way */ } o = null; }
    o = o ?? { id: crypto.randomUUID(), selection: selected, audience, cancelled: false };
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
      const result = await confirmStory({ data: { id: o.id } });
      if (!mounted.current) return;
      setPublished(result); setPhase("done");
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
      if (result === "published" && o) { const r = await confirmStory({ data: { id: o.id } }); setPublished(r); setPhase("done"); return; }
      op.current = null; setPhase("idle"); setError(null);
    } catch (e) { setPhase("failed"); setError(e instanceof Error ? e.message : "Cancellation failed."); }
  };
  const back = () => { if (phase === "done" || (!selection && !busy)) s.pop(); else setConfirmExit(true); };
  const exitDiscard = async () => {
    setConfirmExit(false);
    if (busy) await cancel(); else await remove();
    if (op.current && phase === "done") return;
    s.pop();
  };
  const status = phase === "preparing" ? "Preparing…" : phase === "uploading" ? `Uploading…${percent !== null ? ` ${percent}%` : ""}` : phase === "publishing" ? "Publishing…" : phase === "cancelling" ? "Cancelling…" : null;
  const fmt = (t: string | null) => t ? new Date(t).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "—";

  if (phase === "done" && published) return <Screen title="New story" onBack={s.pop}>
    <div className="mx-auto max-w-md py-10 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary/15 text-primary"><Check className="h-7 w-7" /></div>
      <h2 className="mt-4 font-display text-xl font-bold">Story published</h2>
      <p className="mt-2 text-sm text-muted-foreground">Audience: {published.audience === "close_friends" ? "Close friends" : "Everyone"}</p>
      <p className="mt-1 text-sm text-muted-foreground">Expires {fmt(published.expires_at)}</p>
      <Button className="mt-6 w-full" onClick={s.pop}>Done</Button>
    </div>
  </Screen>;

  return <Screen title="New story" onBack={back}>
    <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void choose(f); }} />
    <div className="mx-auto max-w-md px-5 pb-32 lg:pb-8">
      <div className="relative mx-auto aspect-[9/16] h-[50vh] max-w-full overflow-hidden rounded-3xl bg-surface">
        {selection ? (selection.info.kind === "photo"
          ? <img src={selection.url} alt="Story preview" className="h-full w-full object-contain" style={{ imageOrientation: "from-image" }} />
          : <>
            <video ref={video} src={selection.url} playsInline preload="metadata" className="h-full w-full object-contain" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
            <button aria-label={playing ? "Pause" : "Play"} onClick={() => { const v = video.current; if (v) { if (v.paused) void v.play().catch(() => {}); else v.pause(); } }} className="press absolute bottom-3 left-3 grid h-11 w-11 place-items-center rounded-full bg-background/80">{playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}</button>
            <span className="absolute bottom-5 right-4 rounded-full bg-background/80 px-2 py-0.5 text-xs font-semibold">{Math.round(selection.info.duration ?? 0)}s</span>
          </>)
          : <button onClick={() => input.current?.click()} disabled={inspecting} className="press flex h-full w-full flex-col items-center justify-center gap-3 text-muted-foreground">
            {inspecting ? <Loader2 className="h-8 w-8 animate-spin" /> : <ImagePlus className="h-10 w-10" />}
            <span className="font-semibold text-foreground">{inspecting ? "Checking file…" : "Choose a photo or video"}</span>
            <span className="px-6 text-xs">JPEG, PNG, GIF, WebP up to 20 MB · MP4, MOV, WebM up to 100 MB and 60 seconds</span>
          </button>}
      </div>
      {selection && <div className="mt-3 flex gap-2">
        <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => input.current?.click()}><RefreshCw className="mr-2 h-4 w-4" />Replace</Button>
        <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => void remove()}><Trash2 className="mr-2 h-4 w-4" />Remove</Button>
      </div>}
      <h3 className="mt-6 text-sm font-semibold">Who can see this story?</h3>
      <div role="radiogroup" className="mt-2 grid grid-cols-2 gap-2">
        {([["everyone", "Everyone", Globe2], ["close_friends", "Close friends", Lock]] as const).map(([value, label, Icon]) =>
          <button key={value} role="radio" aria-checked={audience === value} disabled={busy} onClick={() => setAudience(value)}
            className={`press flex items-center justify-center gap-2 rounded-2xl border py-3 text-sm font-semibold ${audience === value ? "border-primary bg-primary/15 text-foreground" : "border-border bg-surface text-muted-foreground"}`}><Icon className="h-4 w-4" />{label}</button>)}
      </div>
      {audience === "close_friends" && <div className="mt-2 rounded-xl bg-surface p-3 text-xs text-muted-foreground">
        {friends.data === 0 ? "Your Close friends list is empty, so nobody else will be able to see this story." : friends.data ? `${friends.data} ${friends.data === 1 ? "person" : "people"} on your Close friends list.` : "Checking your Close friends list…"}
        <button disabled={busy} onClick={() => s.push({ k: "close-friends" })} className="ml-1 font-semibold text-primary underline">Manage list</button>
      </div>}
      <p className="mt-3 text-xs text-muted-foreground">Your story expires 24 hours after publishing.</p>
      {status && <p role="status" className="mt-4 flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />{status}</p>}
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
      <div className="mt-4 flex gap-2">
        {busy && phase !== "cancelling" && phase !== "publishing" && <Button variant="secondary" onClick={() => void cancel()}>Cancel</Button>}
        <Button className="flex-1" disabled={!selection || !audience || busy || inspecting} onClick={() => void publish()}>{phase === "failed" ? "Retry" : "Publish"}</Button>
      </div>
      {!audience && selection && <p className="mt-2 text-center text-xs text-muted-foreground">Choose an audience to publish.</p>}
    </div>
    <Dialog open={confirmExit} onOpenChange={setConfirmExit}>
      <DialogContent>
        <DialogTitle>Discard this story?</DialogTitle>
        <p className="text-sm text-muted-foreground">{busy ? "The upload will be cancelled. If it was already published, it stays published." : "Your selected file won't be published."}</p>
        <div className="mt-4 flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => setConfirmExit(false)}>Keep editing</Button><Button variant="destructive" className="flex-1" onClick={() => void exitDiscard()}>Discard</Button></div>
      </DialogContent>
    </Dialog>
  </Screen>;
}
