import { useEffect, useState } from "react";
import { ChevronDown, SkipBack, SkipForward, Bookmark, Download, Share2, Volume2, Check } from "lucide-react";
import { BEATS, beatById, durSecs, isDbBeat, producerByName } from "./data";
import { useStore } from "./store";
import { Avatar, Cover, PlayBtn, beatIdx } from "./ui";

const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

/** Full-screen music player for the beat currently loaded in the shared player. */
export function FullPlayer() {
  const s = useStore();
  const b = s.current;
  const real = !!b && isDbBeat(b);
  // Demo beats have no audio file: simulate a position so the screen stays consistent
  const [fake, setFake] = useState(0);
  useEffect(() => { setFake(0); }, [b?.id]);
  useEffect(() => {
    if (!b || real || !s.playing) return;
    const total = durSecs(b.duration);
    const i = setInterval(() => setFake((x) => (x + 0.25) % total), 250);
    return () => clearInterval(i);
  }, [b, real, s.playing]);
  if (!b) return (
    <div className="absolute inset-0 z-30 grid place-items-center bg-background">
      <div className="text-center"><p className="text-muted-foreground">Nothing is playing.</p><button onClick={s.pop} className="press mt-3 rounded-full bg-surface px-4 py-2 font-semibold">Close</button></div>
    </div>
  );
  const time = real ? s.audio.time : fake;
  const dur = real ? s.audio.dur || durSecs(b.duration) : durSecs(b.duration);
  const idx = BEATS.findIndex((x) => x.id === b.id);
  const go = (d: number) => { const n = BEATS[(idx + d + BEATS.length) % BEATS.length]; if (n) s.play(n); };
  const name = b.producer.replace("@", "");
  const rp = s.profiles.find((p) => p.username === name);
  const mine = b.producerId && b.producerId === s.me.id;
  const display = rp?.display_name ?? (mine ? s.me.name : producerByName(name)?.name ?? name);
  const photo = rp?.avatar_url ?? (mine ? s.me.photo : null);
  const r = s.beatRating(b);
  const openProducer = () => { s.pop(); if (mine) s.goTab("profile"); else s.push({ k: "producer", name }); };
  const share = async () => {
    const url = window.location.origin;
    const text = `${b.title} by ${b.producer} on Beat Room`;
    try { if (navigator.share) await navigator.share({ title: b.title, text, url }); else { await navigator.clipboard.writeText(`${text} — ${url}`); s.toast("Link copied"); } } catch { /* user cancelled */ }
  };
  const saved = s.saved.has(b.id);
  const dl = s.downloads.has(b.id);
  const unavailable = real && (!b.audioPath || s.audio.err);

  return (
    <div className="no-scrollbar absolute inset-0 z-30 overflow-y-auto overflow-x-hidden bg-background safe-top">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,var(--purple)_0%,transparent_60%)] opacity-20" />
      <div className="relative mx-auto flex min-h-full w-full max-w-md flex-col px-6 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] lg:max-w-5xl lg:justify-center lg:px-10">
        <div className="flex items-center justify-between py-2">
          <button onClick={s.pop} aria-label="Close player" className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><ChevronDown className="h-5 w-5" /></button>
          <span className="text-xs font-semibold uppercase tracking-[0.25em] text-muted-foreground">Now playing</span>
          <span className="h-10 w-10" />
        </div>
        <div className="mt-4 flex flex-1 flex-col lg:mt-8 lg:grid lg:flex-none lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-center lg:gap-12">
          <button onClick={() => s.push({ k: "beat", id: b.id })} className="press mx-auto aspect-square w-full max-w-[340px] lg:max-w-none" aria-label="Open beat page">
            <Cover index={beatIdx(b)} title={b.title} size="100%" rounded="rounded-3xl" big />
          </button>
          <div className="mt-6 min-w-0 lg:mt-0">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h1 className="line-clamp-2 break-words font-display text-3xl font-bold leading-tight lg:text-4xl">{b.title}</h1>
                <button onClick={openProducer} className="press mt-2 flex items-center gap-2 text-left">
                  <Avatar name={display} photo={photo ?? null} size={30} />
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold">{display}</span><span className="block text-[11px] text-muted-foreground">@{name}</span></span>
                  <span className="rounded-full border border-purple/40 bg-purple/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.15em] text-purple-light">Producer</span>
                </button>
              </div>
              <button onClick={() => s.toggleSave(b)} aria-label={saved ? "Unsave" : "Save"} className={`press grid h-11 w-11 shrink-0 place-items-center rounded-full ${saved ? "bg-primary text-primary-foreground" : "bg-surface"}`}><Bookmark className="h-5 w-5" fill={saved ? "currentColor" : "none"} /></button>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
              <span className="rounded-full bg-purple/20 px-2.5 py-1 font-semibold text-purple-light">{b.bpm} BPM</span>
              <span className="rounded-full bg-surface px-2.5 py-1">{b.genre}</span>
              <span className="rounded-full bg-surface px-2.5 py-1">★ {r.count ? `${r.avg.toFixed(1)} · ${r.count}` : "No ratings yet"}</span>
            </div>
            {unavailable ? <p className="mt-6 rounded-2xl border border-primary/40 bg-primary/10 p-3 text-sm font-semibold text-primary">Audio unavailable</p> : <>
              <input type="range" aria-label="Seek" min={0} max={dur || 0} step={0.1} value={Math.min(time, dur)} disabled={!real}
                onChange={(e) => s.audio.seek(Number(e.target.value))} className="mt-6 h-1.5 w-full accent-primary" />
              <div className="mt-1 flex justify-between text-xs tabular-nums text-muted-foreground"><span>{mmss(time)}</span><span>{mmss(dur)}</span></div>
              {!real && <p className="mt-1 text-center text-[11px] text-muted-foreground">Demo beat · preview only</p>}
            </>}
            <div className="mt-4 flex items-center justify-center gap-8">
              <button onClick={() => go(-1)} aria-label="Previous beat" className="press text-foreground"><SkipBack className="h-7 w-7" fill="currentColor" /></button>
              <PlayBtn on={s.playing} onClick={() => (unavailable ? s.toast("Audio unavailable") : s.setPlaying(!s.playing))} size={72} />
              <button onClick={() => go(1)} aria-label="Next beat" className="press text-foreground"><SkipForward className="h-7 w-7" fill="currentColor" /></button>
            </div>
            <div className="mt-6 flex items-center gap-3">
              <Volume2 className="h-5 w-5 shrink-0 text-muted-foreground" />
              <input type="range" aria-label="Volume" min={0} max={1} step={0.05} value={s.audio.vol} onChange={(e) => s.audio.setVol(Number(e.target.value))} className="h-1 min-w-0 flex-1 accent-[var(--purple)]" />
            </div>
            <div className="mt-6 grid grid-cols-2 gap-2">
              <button onClick={() => !dl && s.download(b)} className="press flex items-center justify-center gap-2 rounded-full bg-surface py-3 text-sm font-semibold">{dl ? <><Check className="h-4 w-4" />Downloaded</> : s.downloading === b.id ? "Downloading…" : <><Download className="h-4 w-4" />Download</>}</button>
              <button onClick={share} className="press flex items-center justify-center gap-2 rounded-full bg-surface py-3 text-sm font-semibold"><Share2 className="h-4 w-4" />Share</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export { beatById };
