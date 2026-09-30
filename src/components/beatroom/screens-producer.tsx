import { useCallback, useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ago } from "./notifications";
import { producerByName } from "./data";
import { Bell, Eye, Upload, Monitor, Check, Music2, Radio, ImagePlus, Trophy } from "lucide-react";
import { BEATS, LIVES, GENRES, SAVED_SESSIONS, beatById, beatStats, weekTrend, isDbBeat, kfmt, type Beat } from "./data";
import { useStore } from "./store";
import { Avatar, Cover, Screen, BeatRow, Chip, Logo, beatIdx, useIsDesktop, fileToDataUrl, PlayBtn } from "./ui";
import { SessionCard } from "./screens-social";

/** Freestyler / Producer switch, only for accounts with both roles */
export function ModeSwitch({ className = "" }: { className?: string }) {
  const s = useStore();
  if (s.me.role !== "both") return null;
  return (
    <div className={`flex rounded-full border border-border bg-surface p-0.5 text-[11px] font-bold ${className}`}>
      {(["freestyler", "producer"] as const).map((m) => (
        <button key={m} onClick={() => s.mode !== m && s.setMode(m)} className={`press rounded-full px-3 py-1.5 capitalize transition ${s.mode === m ? (m === "producer" ? "bg-purple text-foreground" : "bg-primary text-primary-foreground") : "text-muted-foreground"}`}>{m}</button>
      ))}
    </div>
  );
}

function Section({ title, action, onAction, children }: { title: string; action?: string | undefined; onAction?: () => void; children: React.ReactNode }) {
  return (
    <section className="mt-7">
      <div className="mb-3 flex items-end justify-between px-5 md:px-8"><h2 className="font-display text-xl font-bold tracking-tight">{title}</h2>{action && <button onClick={onAction} className="press text-xs font-semibold text-muted-foreground hover:text-foreground">{action}</button>}</div>
      {children}
    </section>
  );
}

/** Mock mapping: which live rooms are using each of my beats */
function myBeatLives(mine: Beat[]) {
  if (!mine.length) return [];
  return LIVES.slice(0, Math.min(LIVES.length, mine.length + 1)).map((l, i) => ({ live: l, beat: mine[i % mine.length]! }));
}

function totals(beats: Beat[], rating: (b: Beat) => { avg: number; count: number }) {
  const st = beats.map(beatStats);
  const rs = beats.map(rating).filter((r) => r.count);
  const rc = rs.reduce((a, r) => a + r.count, 0);
  return {
    plays: st.reduce((a, x) => a + x.plays, 0), uses: st.reduce((a, x) => a + x.uses, 0), saves: st.reduce((a, x) => a + x.saves, 0),
    avg: rc ? rs.reduce((a, r) => a + r.avg * r.count, 0) / rc : 0, ratings: rc,
  };
}

export function ProducerHome() {
  const s = useStore();
  const unread = s.unread;
  const mine = s.myBeats;
  const saved = BEATS.filter((b) => s.saved.has(b.id));
  const lives = myBeatLives(mine);
  const real = s.notifs.filter((n) => n.type === "beat_rating" || n.type === "beat_used" || n.type === "saved_beat").slice(0, 5).map((n) => n.body);
  const activity = real.length ? real : [mine.length ? "No ratings, saves or uses yet." : "Publish your first beat to see activity here."];
  return (
    <div className="animate-fade-up">
      <header className="flex items-center justify-between gap-3 px-5 pb-3 pt-2 md:px-8 lg:pt-6">
        <div className="flex items-center gap-2 lg:hidden"><Logo splashTarget className="h-9 w-9" /><span className="font-display text-xl font-bold tracking-tight">Beat Room</span></div>
        <h1 className="hidden font-display text-3xl font-bold tracking-tight lg:block">Studio</h1>
        <div className="flex items-center gap-2">
          <button aria-label="Notifications" onClick={() => s.push({ k: "notifs" })} className="press relative grid h-10 w-10 place-items-center rounded-full bg-surface"><Bell className="h-5 w-5" />{unread > 0 && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary" />}</button>
        </div>
      </header>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6 lg:px-8">
        <div className="min-w-0">
          <div className="px-5 md:px-8 lg:px-0">
            <button onClick={() => s.push({ k: "lives" })} className="press relative block w-full overflow-hidden rounded-3xl border border-border p-5 text-left" style={{ background: "linear-gradient(135deg, oklch(0.28 0.11 26), oklch(0.22 0.12 295))" }}>
              <span className="flex w-fit items-center gap-1.5 rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary-foreground" />LIVE NOW</span>
              <p className="mt-3 font-display text-2xl font-bold">{LIVES.length} Beat Rooms live</p>
              <div className="mt-3 flex -space-x-2">{LIVES.flatMap((l) => l.participants).slice(0, 6).map((p) => <Avatar key={p} name={p} size={34} />)}</div>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-xs font-bold text-background"><Eye className="h-3.5 w-3.5" />Watch live</span>
              <p className="mt-2 text-[11px] text-foreground/70">In Producer mode you join as a spectator.</p>
            </button>
            {lives.length > 0 && (
              <button onClick={() => s.push({ k: "beatlives" })} className="press mt-3 flex w-full items-center gap-3 rounded-2xl border border-purple/40 bg-purple/10 p-3 text-left">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-purple/30"><Radio className="h-5 w-5 text-purple-light" /></span>
                <span className="min-w-0 flex-1"><span className="block font-semibold">Your beats are live</span><span className="block truncate text-xs text-muted-foreground">{lives.length} Beat Rooms are using your beats</span></span>
              </button>
            )}
          </div>

          <Section title="Your beats" action={mine.length ? "View all" : undefined} onAction={() => s.goTab("profile")}>
            {mine.length ? <div className="grid grid-cols-1 gap-2 px-4 md:px-8 lg:px-0 xl:grid-cols-2">{mine.slice(0, 4).map((b) => <BeatRow key={b.id} b={b} pill />)}</div>
              : <div className="mx-5 rounded-3xl border border-dashed border-border p-6 text-center md:mx-8 lg:mx-0"><Music2 className="mx-auto h-7 w-7 text-muted-foreground" /><p className="mt-2 font-semibold">No beats yet</p><p className="text-sm text-muted-foreground">Tap the Beat Room button to publish your first beat.</p>
                <button onClick={() => s.push({ k: "publish" })} className="press mt-4 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Publish beat</button></div>}
          </Section>

          <Section title="Saved beats">
            {saved.length ? <div className="grid grid-cols-1 gap-2 px-4 md:px-8 lg:px-0 xl:grid-cols-2">{saved.slice(0, 4).map((b) => <BeatRow key={b.id} b={b} pill />)}</div>
              : <p className="px-5 text-sm text-muted-foreground md:px-8 lg:px-0">Save beats from other producers with the bookmark icon.</p>}
          </Section>
        </div>
        <aside className="min-w-0 lg:mt-0">
          <Section title="Recent activity">
            <div className="mx-5 divide-y divide-border rounded-3xl border border-border bg-surface md:mx-8 lg:mx-0">
              {activity.map((a, i) => <button key={a + i} onClick={() => real.length && s.push({ k: "notifs" })} className="block w-full truncate px-4 py-3 text-left text-sm">{a}</button>)}
            </div>
          </Section>
        </aside>
      </div>
    </div>
  );
}

function StatBox({ v, l, red }: { v: string | number; l: string; red?: boolean }) {
  return <div className="rounded-2xl border border-border bg-surface p-4"><p className={`font-display text-2xl font-bold tabular-nums ${red ? "text-primary" : ""}`}>{v}</p><p className="mt-0.5 text-xs text-muted-foreground">{l}</p></div>;
}

export function AnalyticsScreen() {
  const s = useStore();
  const mine = s.myBeats;
  const t = totals(mine, s.beatRating);
  const trend = weekTrend(s.me.username, Math.max(t.uses, mine.length * 3));
  const max = Math.max(1, ...trend);
  const days = ["M", "T", "W", "T", "F", "S", "S"];
  return (
    <div className="px-5 pb-8 animate-fade-up md:px-8 lg:pt-4">
      <div className="flex items-center justify-between pt-2"><h1 className="font-display text-3xl font-bold tracking-tight">Analytics</h1></div>
      <div className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        <StatBox v={mine.length} l="Beats published" /><StatBox v={kfmt(t.uses)} l="Total uses" red /><StatBox v={kfmt(t.plays)} l="Total plays" />
        <StatBox v={kfmt(t.saves)} l="Saves" /><StatBox v={t.ratings ? `${t.avg.toFixed(1)} ★` : "—"} l="Average rating" /><StatBox v={s.myFollowers.length} l="Followers" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="rounded-3xl border border-border bg-surface p-5">
          <p className="font-display font-bold">Uses — last 7 days</p>
          <div className="mt-4 flex h-32 items-end gap-2">
            {trend.map((v, i) => <div key={i} className="flex flex-1 flex-col items-center gap-1.5"><div className="w-full rounded-t-lg bg-primary/80" style={{ height: `${(v / max) * 100}%`, minHeight: 4 }} /><span className="text-[10px] text-muted-foreground">{days[i]}</span></div>)}
          </div>
          {!mine.length && <p className="mt-3 text-xs text-muted-foreground">Sample trend — publish beats to start collecting data.</p>}
        </div>
        <div className="flex items-center gap-4 rounded-3xl border border-border bg-surface p-5">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-purple/20"><Trophy className="h-6 w-6 text-purple-light" /></span>
          <div><p className="text-xs text-muted-foreground">Producer ranking</p><p className="font-display text-2xl font-bold">#{mine.length ? Math.max(3, 60 - mine.length * 6) : "—"} <span className="text-sm font-semibold text-muted-foreground">this week</span></p></div>
        </div>
      </div>
      <h2 className="mt-7 font-display text-xl font-bold">Beat performance</h2>
      <div className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
        {mine.length ? mine.map((b) => { const st = beatStats(b); const r = s.beatRating(b); return (
          <button key={b.id} onClick={() => s.push({ k: "beat", id: b.id })} className="press flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-left hover:bg-surface-2">
            <Cover index={beatIdx(b)} title={b.title} size={52} />
            <div className="min-w-0 flex-1"><p className="truncate font-display font-bold">{b.title}</p>
              <p className="truncate text-xs text-muted-foreground">{st.plays.toLocaleString("en-US")} plays · {st.uses.toLocaleString("en-US")} Beat Room uses · {st.saves.toLocaleString("en-US")} saves</p>
              <p className="text-xs"><span className="text-primary">★</span> {r.count ? `${r.avg.toFixed(1)} · ${r.count} ratings` : "No ratings yet"}</p></div>
          </button>); })
          : <p className="text-sm text-muted-foreground">No beats published yet.</p>}
      </div>
    </div>
  );
}

const MOODS = ["Dark", "Chill", "Aggressive", "Melancholic", "Nighttime", "Groove", "Dreamy"];
const PUB_GENRES = [...GENRES, "Jersey", "Experimental"];

export function PublishScreen() {
  const s = useStore();
  const desk = useIsDesktop();
  const fileRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [prog, setProg] = useState(0);
  const [title, setTitle] = useState("");
  const [cover, setCover] = useState<string | null>(null);
  const [bpm, setBpm] = useState("90");
  const [genre, setGenre] = useState("Boom Bap");
  const [mood, setMood] = useState("");
  const [desc, setDesc] = useState("");
  const [dur, setDur] = useState("3:00");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  if (!desk) return (
    <Screen onBack={s.pop}>
      <div className="flex flex-col items-center px-8 pb-40 pt-16 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-full bg-purple/20"><Monitor className="h-9 w-9 text-purple-light" /></span>
        <h1 className="mt-6 font-display text-3xl font-bold">Publish beats from desktop</h1>
        <p className="mt-3 text-sm text-muted-foreground">Beat publishing is currently available from the desktop version of Beat Room.</p>
        <button onClick={s.pop} className="press mt-8 w-full max-w-xs rounded-full bg-primary py-3.5 font-semibold text-primary-foreground">Got it</button>
      </div>
    </Screen>
  );

  const pick = (f: File) => {
    setFile(f); setProg(0);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 60).toUpperCase());
    let p = 0; const iv = window.setInterval(() => { p += 7 + Math.random() * 12; if (p >= 100) { p = 100; window.clearInterval(iv); } setProg(p); }, 120);
  };
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(dur.trim());
  const secs = m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  const bpmN = Number(bpm);
  const errs = { title: !title.trim() ? "Add a title" : null, bpm: !(bpmN >= 40 && bpmN <= 220) ? "BPM between 40 and 220" : null, dur: !(secs >= 10 && secs <= 1200) ? "Use m:ss, e.g. 3:05" : null };
  const publish = async () => {
    setTried(true);
    if (errs.title || errs.bpm || errs.dur || !file || prog < 100) return;
    setBusy(true);
    const ok = await s.publishBeat({ title: title.trim(), cover, bpm: Math.round(bpmN), genre, mood, description: desc.trim(), durationSecs: secs, fileName: file.name });
    setBusy(false);
    if (ok) { setDone(title.trim()); s.toast("Beat published"); }
  };
  const input = "mt-1 w-full rounded-2xl border border-transparent bg-surface px-4 py-3 text-sm outline-none focus:border-purple";
  const label = "text-xs font-semibold uppercase tracking-widest text-muted-foreground";

  if (done) {
    const b = BEATS.find((x) => isDbBeat(x) && x.title === done);
    return (
      <Screen onBack={s.pop}>
        <div className="mx-auto flex max-w-md flex-col items-center px-6 pb-40 pt-12 text-center">
          <span className="grid h-20 w-20 place-items-center rounded-full bg-primary/20"><Check className="h-10 w-10 text-primary" /></span>
          <h1 className="mt-6 font-display text-3xl font-bold">Beat published</h1>
          <p className="mt-2 text-sm text-muted-foreground"><span className="font-semibold text-foreground">{done}</span> is now visible to everyone on Beat Room.</p>
          {b && <div className="mt-6 w-full text-left"><BeatRow b={b} pill /></div>}
          <div className="mt-8 flex w-full gap-2">
            <button onClick={() => { setDone(null); setFile(null); setTitle(""); setCover(null); setDesc(""); setTried(false); }} className="press flex-1 rounded-full bg-surface-2 py-3.5 font-semibold">Publish another</button>
            <button onClick={() => s.goTab("profile")} className="press flex-1 rounded-full bg-primary py-3.5 font-semibold text-primary-foreground">View my beats</button>
          </div>
        </div>
      </Screen>
    );
  }

  return (
    <Screen onBack={s.pop} title="Publish beat" sub="Your beat becomes available to every freestyler on Beat Room.">
      <div className="mx-auto grid max-w-5xl gap-8 px-5 pb-40 pt-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-4">
          <input ref={fileRef} type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.flac,.ogg" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = ""; }} />
          <button onClick={() => fileRef.current?.click()} className={`press flex w-full flex-col items-center gap-2 rounded-3xl border-2 border-dashed p-6 text-center ${tried && !file ? "border-primary" : "border-border"} bg-surface hover:bg-surface-2`}>
            <Upload className="h-7 w-7 text-muted-foreground" />
            {file ? <><p className="max-w-full truncate font-semibold">{file.name}</p>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2"><div className="h-full bg-primary transition-all" style={{ width: `${prog}%` }} /></div>
              <p className="text-xs text-muted-foreground">{prog < 100 ? `Preparing… ${Math.round(prog)}%` : "Ready ✓ · click to replace"}</p></>
              : <><p className="font-semibold">Choose audio file</p><p className="text-xs text-muted-foreground">MP3, WAV, M4A…</p></>}
          </button>
          <input ref={coverRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) fileToDataUrl(f, 480).then(setCover).catch(() => s.toast("Invalid image")); e.target.value = ""; }} />
          <button onClick={() => coverRef.current?.click()} className="press relative mx-auto block aspect-square w-full overflow-hidden rounded-3xl border border-border bg-surface">
            {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground"><ImagePlus className="h-7 w-7" />Add cover (optional)</span>}
          </button>
        </div>
        <div className="space-y-4">
          <label className="block"><span className={label}>Beat title</span><input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="BLUE ROOM" className={input} />{tried && errs.title && <span className="mt-1 block text-xs text-primary">{errs.title}</span>}</label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className={label}>BPM</span><input value={bpm} inputMode="numeric" onChange={(e) => setBpm(e.target.value.replace(/\D/g, ""))} className={input} />{tried && errs.bpm && <span className="mt-1 block text-xs text-primary">{errs.bpm}</span>}</label>
            <label className="block"><span className={label}>Duration</span><input value={dur} onChange={(e) => setDur(e.target.value)} placeholder="3:00" className={input} />{tried && errs.dur && <span className="mt-1 block text-xs text-primary">{errs.dur}</span>}</label>
          </div>
          <div><span className={label}>Genre</span><div className="mt-2 flex flex-wrap gap-2">{PUB_GENRES.map((g) => <button key={g} onClick={() => setGenre(g)} className={`press rounded-full border px-3 py-1.5 text-sm ${genre === g ? "border-primary bg-primary/15" : "border-border text-muted-foreground"}`}>{g}</button>)}</div></div>
          <div><span className={label}>Mood <span className="normal-case tracking-normal">(optional)</span></span><div className="mt-2 flex flex-wrap gap-2">{MOODS.map((g) => <button key={g} onClick={() => setMood(mood === g ? "" : g)} className={`press rounded-full border px-3 py-1.5 text-sm ${mood === g ? "border-purple bg-purple/20 text-purple-light" : "border-border text-muted-foreground"}`}>{g}</button>)}</div></div>
          <label className="block"><span className={label}>Description <span className="normal-case tracking-normal">(optional)</span></span><textarea value={desc} maxLength={280} onChange={(e) => setDesc(e.target.value)} rows={3} className={`${input} resize-none`} /></label>
          {tried && !file && <p className="text-sm text-primary">Choose an audio file first.</p>}
          <button disabled={busy || (!!file && prog < 100)} onClick={publish} className="press glow-red w-full rounded-full bg-primary py-4 font-display text-lg font-bold text-primary-foreground disabled:opacity-60">{busy ? "Publishing…" : "Publish beat"}</button>
          <p className="text-center text-[11px] text-muted-foreground">Prototype: the audio file stays on your computer, only the beat details are published.</p>
        </div>
      </div>
    </Screen>
  );
}

export function BeatDetail({ id }: { id: string }) {
  const s = useStore();
  const b = beatById(id);
  const st = beatStats(b);
  const r = s.beatRating(b);
  const on = s.current?.id === b.id && s.playing;
  const sessions = SAVED_SESSIONS.slice(0, isDbBeat(b) ? 0 : 3).map((x, i) => ({ ...x, id: `${b.id}-s${i}`, beat: b.id }));
  const mine = [...s.mySessions.filter((x) => x.beat === b.id && x.visibility !== "private"), ...sessions];
  return (
    <Screen onBack={s.pop}>
      <div className="mx-auto max-w-4xl px-5 pb-40 md:grid md:grid-cols-[260px_minmax(0,1fr)] md:gap-8">
        <div className="mx-auto aspect-square w-full max-w-[260px]"><Cover index={beatIdx(b)} title={b.title} size="100%" rounded="rounded-3xl" big /></div>
        <div className="mt-5 min-w-0 md:mt-0">
          <h1 className="line-clamp-2 break-words font-display text-3xl font-bold">{b.title}</h1>
          <ProducerLink b={b} />
          <div className="mt-3 flex flex-wrap gap-1.5"><Chip purple>{b.bpm} BPM</Chip><Chip>{b.genre}</Chip>{b.mood && <Chip>{b.mood}</Chip>}<Chip>{b.duration}</Chip></div>
          {b.description && <p className="mt-3 text-sm">{b.description}</p>}
          <div className="mt-4 grid grid-cols-4 rounded-2xl border border-border bg-surface py-3 text-center">
            <div><p className="font-display text-lg font-bold">{r.count ? r.avg.toFixed(1) : "—"}</p><p className="text-[11px] text-muted-foreground">★ · {r.count} ratings</p></div>
            <div><p className="font-display text-lg font-bold text-primary">{kfmt(st.uses)}</p><p className="text-[11px] text-muted-foreground">Uses</p></div>
            <div><p className="font-display text-lg font-bold">{kfmt(st.plays)}</p><p className="text-[11px] text-muted-foreground">Plays</p></div>
            <div><p className="font-display text-lg font-bold">{kfmt(st.saves + (s.saved.has(b.id) && isDbBeat(b) ? 1 : 0))}</p><p className="text-[11px] text-muted-foreground">Saves</p></div>
          </div>
          {isDbBeat(b) && r.count > 0 && <div className="mt-3 space-y-1 rounded-2xl border border-border bg-surface p-3">{s.beatDist(b).map((d) => (
            <div key={d.v} className="flex items-center gap-2 text-[11px] tabular-nums"><span className="w-6">{d.v}★</span><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2"><div className="h-full bg-primary" style={{ width: `${d.total ? (d.n / d.total) * 100 : 0}%` }} /></div><span className="w-9 text-right text-muted-foreground">{d.total ? Math.round((d.n / d.total) * 100) : 0}%</span></div>))}</div>}
          <div className="mt-4 flex items-center gap-3">
            <PlayBtn on={on} onClick={() => s.play(b)} size={52} />
            <button onClick={() => s.toggleSave(b)} className={`press flex-1 rounded-full py-3 font-semibold ${s.saved.has(b.id) ? "bg-surface-2" : "bg-primary text-primary-foreground"}`}>{s.saved.has(b.id) ? "Saved" : "Save beat"}</button>
          </div>
          {isDbBeat(b) ? <BeatComments beatId={b.id.slice(3)} /> : <p className="mt-8 rounded-2xl border border-border bg-surface p-4 text-sm text-muted-foreground">Comments are available on beats published by Beat Room producers.</p>}
          <h2 className="mt-8 font-display text-lg font-bold">Freestyles using this beat</h2>
          <div className="mt-2 grid grid-cols-1 gap-2">{mine.length ? mine.map((x) => <SessionCard key={x.id} s={x} />) : <p className="text-sm text-muted-foreground">No public freestyles on this beat yet.</p>}</div>
        </div>
      </div>
    </Screen>
  );
}

export function BeatLivesScreen() {
  const s = useStore();
  const list = myBeatLives(s.myBeats);
  return (
    <Screen onBack={s.pop} title="Your beats are live" sub="Beat Rooms using your beats right now.">
      <div className="grid grid-cols-1 gap-2 px-4 pb-40 pt-4 md:grid-cols-2">
        {list.map(({ live, beat }) => (
          <button key={live.id} onClick={() => s.push({ k: "live", id: live.id })} className="press flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-left">
            <Cover index={beatIdx(beat)} title={beat.title} size={48} />
            <div className="min-w-0 flex-1"><p className="truncate font-semibold">{live.title}</p><p className="truncate text-xs text-muted-foreground">{beat.title} · {live.participants.length} freestylers · {live.viewers} watching</p></div>
            <Eye className="h-4 w-4 text-muted-foreground" />
          </button>
        ))}
      </div>
    </Screen>
  );
}

function ProducerLink({ b }: { b: Beat }) {
  const s = useStore();
  const name = b.producer.replace("@", "");
  const real = s.profiles.find((p) => p.username === name);
  const photo = real ? real.avatar_url : b.producerId === s.me.id ? s.me.photo : null;
  const display = real?.display_name ?? (b.producerId === s.me.id ? s.me.name : producerByName(name)?.name ?? name);
  return (
    <button onClick={() => (b.producerId === s.me.id ? s.goTab("profile") : s.push({ k: "producer", name }))} className="press mt-2 flex items-center gap-2 text-left">
      <Avatar name={display} photo={photo ?? null} size={32} />
      <span className="min-w-0"><span className="block truncate text-sm font-semibold">{display}</span><span className="block text-[11px] text-muted-foreground">Producer · @{name}</span></span>
    </button>
  );
}

type Cmt = { id: string; user_id: string; body: string; created_at: string; profiles: { username: string; display_name: string; avatar_url: string | null } | null };

function BeatComments({ beatId }: { beatId: string }) {
  const s = useStore();
  const [list, setList] = useState<Cmt[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from("beat_comments").select("id,user_id,body,created_at,profiles(username,display_name,avatar_url)").eq("beat_id", beatId).order("created_at", { ascending: false }).limit(100);
    if (error) { setErr("Couldn't load comments."); setList([]); return; }
    setList(data as unknown as Cmt[]);
  }, [beatId]);
  useEffect(() => {
    void load();
    const ch = supabase.channel(`comments-${beatId}`).on("postgres_changes", { event: "*", schema: "public", table: "beat_comments", filter: `beat_id=eq.${beatId}` }, () => { void load(); }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [beatId, load]);
  const body = text.trim();
  const send = async () => {
    if (!body || body.length > 300 || !s.me.id) return;
    setBusy(true); setErr(null);
    const { error } = await supabase.from("beat_comments").insert({ beat_id: beatId, user_id: s.me.id, body });
    setBusy(false);
    if (error) return setErr("Couldn't post your comment. Try again.");
    setText(""); void load();
  };
  const del = async (id: string) => {
    setList((l) => l?.filter((c) => c.id !== id) ?? l);
    const { error } = await supabase.from("beat_comments").delete().eq("id", id);
    if (error) { s.toast("Couldn't delete comment"); void load(); }
  };
  return (
    <section className="mt-8">
      <h2 className="font-display text-lg font-bold">Comments {list && list.length > 0 && <span className="text-muted-foreground">· {list.length}</span>}</h2>
      <div className="mt-2 flex items-end gap-2">
        <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 300))} rows={1} placeholder="Say something about this beat" className="min-w-0 flex-1 resize-none rounded-2xl border border-transparent bg-surface px-4 py-3 text-base outline-none focus:border-purple" />
        <button disabled={!body || busy} onClick={send} className="press shrink-0 rounded-full bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:opacity-50">{busy ? "…" : "Post"}</button>
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span className="text-primary">{err}</span><span>{text.length}/300</span></div>
      <div className="mt-2 space-y-2">
        {list === null ? <p className="text-sm text-muted-foreground">Loading comments…</p>
          : list.length === 0 ? <p className="text-sm text-muted-foreground">No comments yet. Be the first.</p>
          : list.map((c) => {
            const mine = c.user_id === s.me.id;
            const u = c.profiles;
            return (
              <div key={c.id} className="flex items-start gap-3 rounded-2xl border border-border bg-surface p-3">
                <button onClick={() => (mine ? s.goTab("profile") : u && s.push({ k: "user", name: u.username }))} className="press shrink-0"><Avatar name={u?.display_name ?? "?"} photo={u?.avatar_url ?? null} size={36} /></button>
                <div className="min-w-0 flex-1">
                  <p className="text-xs"><span className="font-semibold">@{u?.username ?? "user"}</span> <span className="text-muted-foreground">· {ago(c.created_at)}</span></p>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{c.body}</p>
                </div>
                {mine && <button onClick={() => del(c.id)} aria-label="Delete comment" className="press p-1 text-muted-foreground hover:text-primary"><Trash2 className="h-4 w-4" /></button>}
              </div>
            );
          })}
      </div>
    </section>
  );
}
