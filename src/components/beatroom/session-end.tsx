import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, Globe, Lock, Pause, Play, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStore, type Summary } from "./store";
import { BEATS, fmt } from "./data";
import { Avatar, Cover, Modal, Stars, beatIdx } from "./ui";
import { uploadRecording, uploadErrorMessage } from "./recorder";
import { eligibleBeats, otherFreestylers, saveSelectedDrafts, type RecordingDraft } from "./session-recordings";
import { SIMON_NAME } from "./simon";
import { SoloSaveProgress } from "./solo-save-progress";
import type { SavePhase } from "./solo-save";
import { CoverPicker } from "./freestyle-cover-picker";
import { FreelPreviewPicker } from "./freel-preview-picker";
import { clampPreviewStart } from "./freels";
import { CaptionField } from "./freel-caption-field";
import { THUMB_DEFAULT_AT, videoFrameThumb } from "./freel-thumb";

export function SessionEnd({ sum }: { sum: Summary }) {
  const s = useStore();
  const drafts = useSyncExternalStore(sum.recordings.subscribe, sum.recordings.snapshot, sum.recordings.snapshot);
  const [selected, setSelected] = useState(() => new Set(drafts.map((d) => d.id)));
  const [users, setUsers] = useState<Record<string, number>>({});
  const [beats, setBeats] = useState<Record<string, number>>({});
  const [postOpen, setPostOpen] = useState(false);
  const [postedIds, setPostedIds] = useState<string[]>([]);
  const [phase, setPhase] = useState<SavePhase | null>(null);
  const [discard, setDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const player = useRef<HTMLVideoElement>(null);
  const urls = useRef(new Map<string, string>());
  const lock = useRef(false);
  const navigating = useRef(false);
  const rated = useRef(false);
  const lifetime = useRef(0);
  const sessionId = useRef(crypto.randomUUID()).current;
  const others = otherFreestylers(sum.cfg.participants, s.me.username, sum.cfg.bot ? SIMON_NAME : undefined);
  const eligible = eligibleBeats(sum.played).map((id) => BEATS.find((b) => b.id === id)).filter((b) => b !== undefined);
  const photo = (n: string) => n.replace(/^@/, "") === s.me.username ? s.me.photo : s.real(n.replace(/^@/, ""))?.profile.avatar_url ?? null;

  useEffect(() => {
    const generation = ++lifetime.current;
    return () => { queueMicrotask(() => {
      if (lifetime.current !== generation) return;
      urls.current.forEach((url) => URL.revokeObjectURL(url)); urls.current.clear();
      sum.recordings.dispose();
    }); };
  }, [sum.recordings]);

  const ratings = () => {
    if (rated.current) return; rated.current = true;
    for (const b of eligible) s.recordRatings({ sessionId, beat: b, beatValue: beats[b.id] ?? 0, userValue: 0 });
    for (const name of others) if (users[name]) s.recordRatings({ sessionId, beat: sum.cfg.beat, beatValue: 0, user: name, userValue: users[name] ?? 0, countUse: false });
  };
  const home = () => {
    if (navigating.current) return; navigating.current = true;
    player.current?.pause(); ratings(); s.goTab("home");
  };
  const play = async (draft: RecordingDraft) => {
    const el = player.current; if (!el || !draft.result) return;
    if (preview === draft.id && !el.paused) { el.pause(); setPreview(null); return; }
    el.pause();
    let url = urls.current.get(draft.id);
    if (!url) { url = URL.createObjectURL(draft.result.blob); urls.current.set(draft.id, url); }
    el.src = url; setPreview(draft.id);
    try { await el.play(); } catch { setPreview(null); setError("This browser couldn't play the preview. The recording is still available to save."); }
  };
  const save = async (visibility: "public" | "private" = "private") => {
    if (lock.current || !selected.size) return;
    lock.current = true; setBusy(true); setError(null); player.current?.pause(); setPreview(null);
    try {
      if (!s.uid) throw new Error("not signed in");
      const uid = s.uid;
      await saveSelectedDrafts(sum.recordings.snapshot(), selected, async (draft) => {
        setPhase(draft.result?.mime.startsWith("video/") ? "preparing-video" : "preparing-audio");
        const result = await sum.recordings.ready(draft.id);
        sum.recordings.update(draft.id, { status: "uploading", error: undefined });
        try {
          setPhase("uploading");
          const path = draft.path ?? await uploadRecording(uid, draft.id, result.blob, result.mime);
          sum.recordings.update(draft.id, { path });
          const participantIds = [uid, ...draft.participants.map((n) => s.profiles.find((p) => p.username === n.replace(/^@/, ""))?.id).filter((id): id is string => !!id)];
          const au = { path, mime: result.mime, participantIds: [...new Set(participantIds)] };
          setPhase("finalizing");
          const video = result.mime.startsWith("video/");
          const start = video ? clampPreviewStart(draft.previewStart, result.secs) : null;
          // The still every list shows before any video loads: the first frame of the chosen interval.
          const thumb = video ? await videoFrameThumb(result.blob, start ?? THUMB_DEFAULT_AT).catch(() => null) : null;
          const ok = await s.addSession({ id: draft.id, title: draft.name.trim() || `Recording ${draft.number}`, participants: draft.participants, beat: draft.beat, secs: result.secs, date: "Just now", visibility, audioPath: path, cover: draft.cover ?? null, previewStart: start, caption: draft.caption ?? "", thumb, words: video ? draft.words ?? null : null }, au);
          if (!ok) throw new Error("save");
          sum.recordings.update(draft.id, { status: "saved", error: undefined });
        } catch (e) { sum.recordings.update(draft.id, { status: "ready", error: uploadErrorMessage(e) }); throw e; }
      });
      s.toast(visibility === "public" ? "Freestyles posted" : "Recordings saved privately");
      if (visibility === "public") { setPostedIds([...selected]); setPostOpen(false); } else home();
    } catch (e) { setError(e instanceof Error && (e.message.includes("prepared") || e.message.includes("generated")) ? e.message : uploadErrorMessage(e)); }
    finally { lock.current = false; setBusy(false); setPhase(null); }
  };

  return <div className="no-scrollbar absolute inset-0 z-20 flex flex-col overflow-y-auto overflow-x-hidden bg-background px-5 safe-top animate-fade-up md:px-[max(1.5rem,calc((100%-32rem)/2))]">
    <h1 className="mt-5 text-center font-display text-3xl font-bold">Session ended</h1>
    <div className="mt-4 flex justify-center -space-x-2">{sum.cfg.participants.map((n) => <Avatar key={n} name={n} photo={photo(n)} size={48} className="border-2 border-background" />)}</div>
    <section aria-label="Session summary" className="mt-5 border-y border-border py-3">
      <div className="flex items-center justify-between"><span className="text-sm text-muted-foreground">Duration</span><span className="font-display text-xl font-bold tabular-nums">{fmt(sum.secs)}</span></div>
      <div className="mt-2 flex items-start justify-between gap-4"><span className="shrink-0 text-sm text-muted-foreground">Participants ({sum.cfg.participants.length})</span><span className="min-w-0 break-words text-right text-sm font-semibold">{sum.cfg.participants.map((n) => `@${n.replace(/^@/, "")}`).join(", ")}</span></div>
    </section>
    {others.length > 0 && <section className="mt-5"><h2 className="font-display text-lg font-bold">Rate the freestylers</h2>{others.map((n) => <div key={n} className="border-b border-border py-3"><div className="mb-2 flex items-center gap-2"><Avatar name={n} photo={photo(n)} size={32} /><span className="min-w-0 truncate text-sm font-semibold">@{n.replace(/^@/, "")}</span></div><Stars value={users[n] ?? 0} onChange={busy ? undefined : (value) => setUsers((r) => ({ ...r, [n]: value }))} size={28} /></div>)}</section>}
    {eligible.length > 0 && <section className="mt-5"><h2 className="font-display text-lg font-bold">Rate the beats</h2>{eligible.map((b) => <div key={b.id} className="border-b border-border py-3"><div className="mb-2 flex min-w-0 items-center gap-3"><Cover index={beatIdx(b)} title={b.title} src={b.cover ?? null} size={40} rounded="rounded-lg" /><div className="min-w-0"><p className="truncate text-sm font-semibold">{b.title}</p><p className="truncate text-xs text-muted-foreground">{b.producer}</p></div></div><Stars value={beats[b.id] ?? 0} onChange={busy ? undefined : (value) => setBeats((r) => ({ ...r, [b.id]: value }))} size={28} /></div>)}</section>}
    {drafts.length > 0 && <section className="mt-5" aria-label="Recordings"><h2 className="mb-2 font-display text-lg font-bold">Recordings</h2>
      <div className="space-y-2">{drafts.map((d) => <div key={d.id} className="rounded-lg border border-border bg-surface px-3 py-2"><div className="flex min-w-0 items-center gap-2">
        <label className="grid shrink-0 place-items-center"><input type="checkbox" aria-label={`Select recording ${d.number}`} checked={selected.has(d.id)} disabled={busy || d.status === "saved"} onChange={(e) => setSelected((prev) => { const next = new Set(prev); if (e.target.checked) next.add(d.id); else next.delete(d.id); return next; })} className="h-5 w-5 accent-primary" /></label>
        <div className="min-w-0 flex-1"><input aria-label={`Recording ${d.number} name`} value={d.name} maxLength={120} disabled={busy || d.status === "saved"} onChange={(e) => sum.recordings.update(d.id, { name: e.target.value })} className="w-full min-w-0 bg-transparent py-1 text-base font-semibold outline-none focus:ring-1 focus:ring-primary" /><p className={`text-xs ${d.error ? "text-primary" : "text-muted-foreground"}`}>{d.status === "saved" ? "Saved" : d.status === "uploading" ? "Saving…" : d.error ?? (d.result ? fmt(d.result.secs) : "Preparing…")}</p></div>
        <Button variant="ghost" size="icon" disabled={!d.result || busy} aria-label={preview === d.id ? `Pause recording ${d.number}` : `Play recording ${d.number}`} onClick={() => void play(d)} className="h-10 w-10 shrink-0 rounded-full">{d.status === "saved" ? <Check className="h-4 w-4" /> : !d.result && d.status !== "error" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : preview === d.id ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button>
      </div>{d.status !== "saved" && <div className="mt-2 border-t border-border pt-2"><div className="mb-3"><CaptionField value={d.caption ?? ""} onChange={(caption) => sum.recordings.update(d.id, { caption })} disabled={busy} label={`recording ${d.number}`} /></div><CoverPicker cover={d.cover ?? null} onChange={(cover) => sum.recordings.update(d.id, { cover })} name={s.me.name} photo={s.me.photo} disabled={busy} label={`recording ${d.number}`} size={44} />{d.result?.mime.startsWith("video/") && <div className="mt-3 border-t border-border pt-3"><FreelPreviewPicker blob={d.result.blob} duration={d.result.secs} cover={d.cover ?? null} value={d.previewStart ?? null} onChange={(previewStart) => sum.recordings.update(d.id, { previewStart })} onCoverChange={(cover) => sum.recordings.update(d.id, { cover, previewStart: null })} disabled={busy} label={`recording ${d.number}`} /></div>}</div>}</div>)}</div>
      <video ref={player} playsInline controls={!!preview} onEnded={() => setPreview(null)} className={preview && drafts.find((d) => d.id === preview)?.result?.mime.startsWith("video/") ? "mt-3 max-h-64 w-full rounded-lg bg-surface" : "hidden"} />
      {busy && phase && <div className="mt-4"><SoloSaveProgress phase={phase} /></div>}
    </section>}
    <div className="mt-auto space-y-3 pb-4 pt-6 safe-bottom">
      {error && <p role="alert" className="text-center text-sm text-primary">{error}</p>}
      {!drafts.length ? <Button data-swipe-back onClick={home} className="h-12 w-full rounded-full bg-surface text-foreground hover:bg-surface-2">Back Home</Button> : <div className="flex gap-2"><Button data-swipe-back variant="secondary" disabled={busy} onClick={() => setDiscard(true)} className="h-12 flex-1 rounded-full">Don't Save</Button><Button disabled={busy || !selected.size} onClick={() => void save()} className="h-12 flex-1 rounded-full">{busy ? <><LoaderCircle className="h-4 w-4 animate-spin" />Saving…</> : error ? "Try again" : "Save"}</Button></div>}
      {drafts.length > 0 && <Button variant="outline" disabled={busy || !selected.size} onClick={() => setPostOpen(true)} className="h-12 w-full rounded-full"><Globe className="h-4 w-4" />Post</Button>}
      {postedIds.map((id) => { const post = s.mySessions.find((x) => x.id === id); return post ? <Button key={id} variant="outline" className="h-12 w-full rounded-full" onClick={() => s.push({ k: "session", s: post })}><Play className="h-4 w-4" />View post · {post.title}</Button> : null; })}
      {postedIds.length > 0 && <Button variant="secondary" className="h-12 w-full rounded-full" onClick={() => drafts.some((d) => d.status !== "saved") ? setDiscard(true) : home()}>Back to Home</Button>}
    </div>
    {discard && <Modal onClose={() => setDiscard(false)}><h2 className="font-display text-xl font-bold">Are you sure you want to discard your recordings?</h2>{drafts.some((d) => d.status === "saved") && <p className="mt-2 text-sm text-muted-foreground">Recordings already saved will remain in your profile.</p>}<div className="mt-5 flex gap-2"><Button variant="secondary" onClick={() => setDiscard(false)} className="h-auto flex-1 rounded-full py-3">Cancel</Button><Button onClick={home} className="h-auto flex-1 whitespace-normal rounded-full py-3">Yes, Don’t Save</Button></div></Modal>}
    {postOpen && <Modal onClose={() => !busy && setPostOpen(false)}><div role="dialog" aria-label="Post freestyles"><h2 className="font-display text-xl font-bold">Post freestyles</h2><p className="mt-2 text-sm text-muted-foreground">{selected.size} selected freestyles will be public on your profile. Each recording stays separate.</p>{busy && phase && <div className="mt-4"><SoloSaveProgress phase={phase} /></div>}{error && <p role="alert" className="mt-3 text-sm text-primary">{error}</p>}<div className="mt-5 grid grid-cols-2 gap-3"><Button variant="secondary" disabled={busy} onClick={() => setPostOpen(false)}>Cancel</Button><Button disabled={busy} onClick={() => void save("public")}>{busy ? "Posting…" : "Post"}</Button></div></div></Modal>}
  </div>;
}