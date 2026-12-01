import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Loader2, Music2, Pause, Play, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { segmentBounds, type StoryBeat } from "@/lib/story-composition";
import { BEATS, type Beat } from "./data";
import { Cover, beatIdx } from "./ui";
import { useStore } from "./store";
import { decodeStoryBeat } from "./story-sound";

export function StoryBeatEditor({ current, duration, hasOriginal, preview, onDone, onCancel }: { current: StoryBeat | null; duration: number; hasOriginal: boolean; preview: ReactNode; onDone: (b: StoryBeat | null) => void; onCancel: () => void }) {
  const s = useStore();
  const [search, setSearch] = useState(""), [saved, setSaved] = useState(false), [selected, setSelected] = useState<Beat | null>(() => current ? BEATS.find(b => b.id === `db:${current.id}`) ?? null : null);
  const [draft, setDraft] = useState<StoryBeat | null>(current), [loading, setLoading] = useState(false), [error, setError] = useState<string | null>(null), [playing, setPlaying] = useState(false), [peaks, setPeaks] = useState<number[]>([]), [length, setLength] = useState(0);
  const ctx = useRef<AudioContext | null>(null), buffer = useRef<AudioBuffer | null>(null), source = useRef<AudioBufferSourceNode | null>(null), seq = useRef(0);
  const stop = () => { try { source.current?.stop(); } catch { /* ended */ } source.current = null; setPlaying(false); };
  useEffect(() => { const c = new AudioContext(); ctx.current = c; return () => { seq.current++; try { source.current?.stop(); } catch { /* stopped */ } void c.close(); ctx.current = null; }; }, []);
  const choose = async (b: Beat) => {
    stop(); const c = ctx.current; if (!c || !b.producerId) return;
    const request = ++seq.current; setLoading(true); setError(null); buffer.current = null;
    try {
      await c.resume(); const audio = await decodeStoryBeat(b.id.slice(3), c); if (seq.current !== request) return;
      buffer.current = audio; setLength(audio.duration); setSelected(b);
      const values = audio.getChannelData(0), bins = 80, stride = Math.max(1, Math.floor(values.length / bins));
      setPeaks(Array.from({ length: bins }, (_, i) => { let peak = 0; for (let j = i * stride; j < Math.min(values.length, (i + 1) * stride); j += 16) peak = Math.max(peak, Math.abs(values[j] ?? 0)); return peak; }));
      const previous = current?.id === b.id.slice(3) ? current : null;
      setDraft({ id: b.id.slice(3), producerId: b.producerId, ...segmentBounds(previous?.start ?? 0, duration, audio.duration), volume: previous?.volume ?? .7, originalVolume: previous?.originalVolume ?? 1, artwork: previous?.artwork ?? false, x: previous?.x ?? .5, y: previous?.y ?? .5, size: previous?.size ?? .08, rotation: previous?.rotation ?? 0 });
    } catch (e) { if (seq.current === request) setError(e instanceof Error ? e.message : "Couldn't load beat."); }
    finally { if (seq.current === request) setLoading(false); }
  };
  useEffect(() => { if (selected) void choose(selected); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const play = (b: StoryBeat | null = draft) => {
    stop(); const c = ctx.current, audio = buffer.current; if (!c || !audio || !b) return;
    void c.resume().then(() => {
      if (ctx.current !== c) return;
      const src = c.createBufferSource(), gain = c.createGain(); src.buffer = audio; gain.gain.value = b.volume; src.connect(gain); gain.connect(c.destination);
      source.current = src; src.onended = () => { if (source.current === src) { source.current = null; setPlaying(false); } }; src.start(0, b.start, b.duration); setPlaying(true);
    });
  };
  const term = search.toLowerCase().replace(/^@/, "");
  const rows = BEATS.filter(b => b.audioPath && b.producerId && (!saved || s.saved.has(b.id)) && `${b.title} ${b.producer}`.toLowerCase().includes(term));
  return <div role="dialog" aria-label="Story beat" className="absolute inset-0 z-30 flex flex-col bg-background/95 pt-[max(12px,env(safe-area-inset-top))]">
    <div className="flex items-center justify-between px-3"><Button data-swipe-back variant="ghost" onClick={() => { stop(); onCancel(); }}><X />Cancel</Button>{draft && <Button variant="ghost" disabled={loading || !buffer.current} onClick={() => { stop(); onDone(draft); }}><Check />Done</Button>}</div>
    <div className="relative mx-auto my-3 aspect-[9/16] min-h-0 w-auto max-w-[40%] flex-1 overflow-hidden rounded-lg">{preview}</div>
    <div className="flex max-h-[60%] min-h-0 flex-col rounded-t-3xl border-t border-border bg-surface px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-4">
      <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted-foreground/40" />
      {selected && draft ? <>
        <div className="flex items-center gap-3"><Cover index={beatIdx(selected)} title={selected.title} src={selected.cover ?? null} size={44} rounded="rounded-md" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{selected.title}</p><p className="truncate text-xs text-muted-foreground">{selected.producer}</p></div><Button variant="ghost" size="icon" aria-label="Choose another beat" onClick={() => { stop(); seq.current++; setSelected(null); setDraft(null); }}><Music2 /></Button></div>
        <div className="relative mt-4 h-16" aria-label="Beat waveform">
          <svg viewBox="0 0 320 64" preserveAspectRatio="none" className="h-full w-full text-muted-foreground" aria-hidden>{peaks.map((p, i) => <rect key={i} x={i * 4} y={32 - Math.max(2, p * 28)} width="2" height={Math.max(4, p * 56)} rx="1" fill="currentColor" />)}</svg>
          <div className="pointer-events-none absolute inset-y-0 rounded border-2 border-primary bg-primary/15" style={{ left: `${length ? draft.start / length * 100 : 0}%`, width: `${length ? draft.duration / length * 100 : 100}%` }} />
          <input type="range" aria-label="Beat segment start" min={0} max={Math.max(0, length - draft.duration)} step={.01} value={draft.start} onChange={e => { const next = { ...draft, ...segmentBounds(Number(e.target.value), duration, length) }; setDraft(next); if (playing) play(next); }} className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
        </div>
        <div className="mt-2 flex items-center justify-between"><span className="text-xs tabular-nums">{draft.start.toFixed(2)}s — {(draft.start + draft.duration).toFixed(2)}s · {draft.duration.toFixed(2)}s</span><Button variant="ghost" size="icon" aria-label={playing ? "Pause beat segment" : "Play beat segment"} onClick={() => playing ? stop() : play()}>{playing ? <Pause /> : <Play />}</Button></div>
        <label className="flex items-center gap-3 text-xs">Beat<input type="range" aria-label="Story beat volume" min={0} max={1} step={.01} value={draft.volume} onChange={e => { stop(); setDraft({ ...draft, volume: Number(e.target.value) }); }} className="my-2 min-w-0 flex-1 accent-primary" /></label>
        {hasOriginal && <label className="flex items-center gap-3 text-xs">Original<input type="range" aria-label="Original video volume" min={0} max={1} step={.01} value={draft.originalVolume} onChange={e => setDraft({ ...draft, originalVolume: Number(e.target.value) })} className="my-2 min-w-0 flex-1 accent-primary" /></label>}
        <div className="mt-3 flex gap-2"><Button variant={draft.artwork ? "default" : "secondary"} className="flex-1" onClick={() => setDraft({ ...draft, artwork: true })}>Artwork</Button><Button variant={!draft.artwork ? "default" : "secondary"} className="flex-1" onClick={() => setDraft({ ...draft, artwork: false })}>No artwork</Button><Button variant="ghost" size="icon" aria-label="Remove attached beat" onClick={() => { stop(); onDone(null); }}><Trash2 /></Button></div>
      </> : <>
        <label className="flex items-center gap-2 rounded-lg bg-surface-2 px-3"><Search className="size-4 text-muted-foreground" /><input aria-label="Search story beats" placeholder="Search beats or producers" value={search} onChange={e => setSearch(e.target.value)} className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none" /></label>
        <div className="my-3 flex gap-2"><Button size="sm" variant={!saved ? "default" : "secondary"} onClick={() => setSaved(false)}>Explore</Button><Button size="sm" variant={saved ? "default" : "secondary"} onClick={() => setSaved(true)}>Saved</Button></div>
        <div className="min-h-0 overflow-y-auto overscroll-contain">{rows.map(b => <div key={b.id} className="flex items-center gap-2 border-b border-border py-2"><Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start gap-3 rounded-lg p-1 text-left" disabled={loading} onClick={() => void choose(b)}><Cover index={beatIdx(b)} title={b.title} src={b.cover ?? null} size={42} rounded="rounded-md" /><span className="min-w-0"><span className="block truncate text-sm font-semibold">{b.title}</span><span className="block truncate text-xs text-muted-foreground">{b.producer} · {b.duration}</span></span></Button><Button variant="ghost" size="icon" aria-label={`Preview ${b.title}`} disabled={loading} onClick={() => { void choose(b).then(() => { const audio = buffer.current; if (audio && b.producerId) play({ id: b.id.slice(3), producerId: b.producerId, ...segmentBounds(0, duration, audio.duration), volume: .7, originalVolume: 1, artwork: false, x: .5, y: .5, size: .08, rotation: 0 }); }); }}><Play /></Button></div>)}{!rows.length && <p className="py-6 text-center text-sm text-muted-foreground">No beats found</p>}</div>
      </>}
      {loading && <p role="status" className="flex items-center gap-2 py-3 text-sm"><Loader2 className="size-4 animate-spin" />Loading beat…</p>}{error && <p role="alert" className="py-3 text-xs text-destructive">{error}</p>}
    </div>
  </div>;
}