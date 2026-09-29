import { useEffect, useRef, useState } from "react";
import { Bell, Eye, Heart, Send, Users, Clock } from "lucide-react";
import { BEATS, PLAYLISTS, GENRES, LIVES, LIVE_COMMENTS, NOTIFICATIONS, beatById, fmt } from "./data";
import { useStore } from "./store";
import { Logo, Cover, Avatar, Wave, SectionTitle, Screen, BeatRow, Sheet, Chip, beatIdx, ProgressRing } from "./ui";

export function HomeScreen() {
  const s = useStore();
  const unread = NOTIFICATIONS.filter((n) => n.unread).length;
  const liveCount = LIVES.reduce((a, l) => a + l.participants.length, 0) * 13;
  return (
    <div className="animate-fade-up">
      <header className="flex items-center justify-between px-5 pb-5 pt-2">
        <div className="flex items-center gap-2"><Logo className="h-9 w-9" /><span className="font-display text-xl font-bold tracking-tight">Beat Room</span></div>
        <button aria-label="Notifiche" onClick={() => s.push({ k: "notifs" })} className="press relative grid h-10 w-10 place-items-center rounded-full bg-surface">
          <Bell className="h-5 w-5" />{unread > 0 && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary" />}
        </button>
      </header>

      <button onClick={() => s.push({ k: "lives" })} className="press mx-5 mb-7 block w-[calc(100%-2.5rem)] overflow-hidden rounded-3xl border border-border p-5 text-left"
        style={{ background: "linear-gradient(135deg, oklch(0.32 0.13 26) 0%, oklch(0.25 0.14 295) 100%)" }}>
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-foreground"><span className="h-2 w-2 animate-pulse rounded-full bg-primary" />Live ora</p>
        <p className="mt-2 font-display text-2xl font-bold leading-tight">{liveCount} freestyler<br />in Beat Room</p>
        <div className="mt-4 flex items-center justify-between">
          <div className="flex -space-x-2">{LIVES[0]!.participants.concat(LIVES[1]!.participants).slice(0, 5).map((n) => <Avatar key={n} name={n} size={30} />)}</div>
          <span className="rounded-full bg-foreground px-3 py-1.5 text-xs font-bold text-background">Guarda le live</span>
        </div>
      </button>

      <SectionTitle action="Vedi tutti" onAction={() => s.goTab("profile", 1)}>Beat salvati</SectionTitle>
      <div className="no-scrollbar mb-7 flex gap-3 overflow-x-auto px-5">
        {PLAYLISTS.map((pl, i) => (
          <button key={pl.id} onClick={() => s.push({ k: "playlist", id: pl.id })} className="press w-32 shrink-0 text-left">
            <Cover index={i + 2} title={pl.title} size={128} rounded="rounded-2xl" big />
            <p className="mt-2 truncate text-sm font-semibold">{pl.title}</p>
            <p className="text-xs text-muted-foreground">{pl.beats.length} beat</p>
          </button>
        ))}
      </div>

      <SectionTitle>Per te</SectionTitle>
      <div className="mb-7">{BEATS.slice(0, 10).map((b) => <BeatRow key={b.id} b={b} />)}</div>

      <SectionTitle>Generi</SectionTitle>
      <div className="grid grid-cols-2 gap-3 px-5">
        {GENRES.map((g, i) => (
          <button key={g} onClick={() => s.push({ k: "genre", g })} className="press relative h-20 overflow-hidden rounded-2xl border border-border bg-surface p-3 text-left">
            <span className="font-display text-lg font-bold">{g}</span>
            <span className="absolute bottom-2 left-3 text-[11px] text-muted-foreground">{BEATS.filter((b) => b.genre === g).length} beat</span>
            <span className={`absolute -bottom-6 -right-6 h-16 w-16 rounded-full border-[6px] ${i % 3 === 2 ? "border-purple" : i % 2 ? "border-primary" : "border-surface-2"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

export function GenreScreen({ g }: { g: string }) {
  const s = useStore();
  return (
    <Screen onBack={s.pop} title={g} sub="Beat selezionati per il tuo flow.">
      <div className="space-y-2 px-4 pb-40 pt-4">{BEATS.filter((b) => b.genre === g).map((b) => <BeatRow key={b.id} b={b} pill />)}</div>
    </Screen>
  );
}

export function PlaylistScreen({ id }: { id: string }) {
  const s = useStore();
  const pl = PLAYLISTS.find((p) => p.id === id)!;
  const i = PLAYLISTS.indexOf(pl);
  return (
    <Screen onBack={s.pop}>
      <div className="flex flex-col items-center px-5 pt-2">
        <Cover index={i + 2} title={pl.title} size={180} rounded="rounded-3xl" big />
        <h1 className="mt-4 font-display text-2xl font-bold">{pl.title}</h1>
        <p className="text-sm text-muted-foreground">{pl.beats.length} beat · Playlist salvata</p>
      </div>
      <div className="space-y-2 px-4 pb-40 pt-5">{pl.beats.map((id) => <BeatRow key={id} b={beatById(id)} pill />)}</div>
    </Screen>
  );
}

export function NotificationsScreen() {
  const s = useStore();
  const [read, setRead] = useState<Set<string>>(new Set(NOTIFICATIONS.filter((n) => !n.unread).map((n) => n.id)));
  return (
    <Screen onBack={s.pop} title="Notifiche" right={<button onClick={() => { setRead(new Set(NOTIFICATIONS.map((n) => n.id))); s.toast("Tutte lette"); }} className="press text-xs font-semibold text-muted-foreground">Segna tutte lette</button>}>
      <div className="px-3 pb-10 pt-3">
        {NOTIFICATIONS.map((n) => {
          const isProd = ["nox", "mattybeats"].includes(n.user);
          return (
            <button key={n.id} onClick={() => { setRead((r) => new Set(r).add(n.id)); if (n.user !== "Beat Room") s.push(isProd ? { k: "producer", name: n.user } : { k: "user", name: n.user }); }}
              className={`press flex w-full items-center gap-3 rounded-2xl p-3 text-left ${read.has(n.id) ? "" : "bg-surface"}`}>
              {n.user === "Beat Room" ? <div className="grid h-11 w-11 place-items-center rounded-full bg-foreground"><Logo className="h-10 w-10" /></div> : <Avatar name={n.user} />}
              <p className="flex-1 text-sm"><span className="font-semibold">{n.user}</span> <span className="text-muted-foreground">{n.text}</span><span className="block text-xs text-muted-foreground">{n.time}</span></p>
              {!read.has(n.id) && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
            </button>
          );
        })}
      </div>
    </Screen>
  );
}

export function LivesScreen() {
  const s = useStore();
  const [queued, setQueued] = useState<Set<string>>(new Set());
  return (
    <Screen onBack={s.pop} title="Live ora" sub={`${LIVES.length} Beat Room in diretta`}>
      <div className="space-y-3 px-4 pb-40 pt-4">
        {LIVES.map((l) => {
          const b = beatById(l.beat);
          return (
            <div key={l.id} className="overflow-hidden rounded-3xl border border-border bg-surface">
              <button onClick={() => s.push({ k: "live", id: l.id })} className="press relative block h-32 w-full text-left" style={{ background: "linear-gradient(135deg, oklch(0.28 0.11 26), oklch(0.22 0.12 295))" }}>
                <div className="absolute inset-0 flex items-center justify-center gap-3">
                  {l.participants.map((p, i) => <Avatar key={p} name={p} size={52} active={i === 0} />)}
                </div>
                <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold"><span className="h-1.5 w-1.5 rounded-full bg-primary-foreground" />LIVE</span>
                <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-background/60 px-2 py-0.5 text-[11px] font-semibold"><Eye className="h-3 w-3" />{l.viewers}</span>
                <span className="absolute bottom-2 left-3 text-[11px] font-semibold">Turno di {l.participants[0]}</span>
              </button>
              <div className="p-3">
                <p className="font-display font-bold">{l.title}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{l.participants.join(", ")}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <Chip purple>{b.title}</Chip><Chip>{b.bpm} BPM</Chip>
                  <span className="flex items-center gap-1 text-muted-foreground"><Clock className="h-3 w-3" />{l.waiting.length} in attesa</span>
                </div>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => s.push({ k: "live", id: l.id })} className="press flex-1 rounded-full bg-foreground py-2.5 text-sm font-semibold text-background">Guarda</button>
                  {l.open && (
                    <button onClick={() => { setQueued((q) => new Set(q).add(l.id)); s.toast(`In coda: posizione ${l.waiting.length + 1}`); }} disabled={queued.has(l.id)}
                      className={`press flex-1 rounded-full py-2.5 text-sm font-semibold ${queued.has(l.id) ? "bg-purple/20 text-purple-light" : "bg-primary text-primary-foreground"}`}>
                      {queued.has(l.id) ? "In attesa" : l.participants.length < 4 ? "Unisciti" : "Mettiti in attesa"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Screen>
  );
}

export function LiveScreen({ id }: { id: string }) {
  const s = useStore();
  const l = LIVES.find((x) => x.id === id)!;
  const b = beatById(l.beat);
  const [secs, setSecs] = useState(143);
  const [comments, setComments] = useState<{ u: string; t: string; me?: boolean }[]>(LIVE_COMMENTS.slice(0, 3).map(([u, t]) => ({ u, t })));
  const [txt, setTxt] = useState("");
  const [hearts, setHearts] = useState<number[]>([]);
  const [waitSheet, setWaitSheet] = useState(false);
  const [queued, setQueued] = useState(false);
  const ci = useRef(3);
  const listRef = useRef<HTMLDivElement>(null);
  const turnLen = Math.round((16 * 240) / b.bpm);
  const active = Math.floor(secs / turnLen) % l.participants.length;
  const prog = (secs % turnLen) / turnLen;
  useEffect(() => {
    const t = setInterval(() => setSecs((x) => x + 1), 1000);
    const c = setInterval(() => { const [u, tt] = LIVE_COMMENTS[ci.current % LIVE_COMMENTS.length]!; ci.current++; setComments((x) => [...x.slice(-30), { u, t: tt }]); }, 2600);
    return () => { clearInterval(t); clearInterval(c); };
  }, []);
  useEffect(() => { listRef.current?.scrollTo({ top: 99999, behavior: "smooth" }); }, [comments]);
  const react = () => { const k = Date.now(); setHearts((h) => [...h, k]); setTimeout(() => setHearts((h) => h.filter((x) => x !== k)), 1400); };
  const send = () => { if (!txt.trim()) return; setComments((x) => [...x, { u: s.me.name, t: txt.trim(), me: true }]); setTxt(""); };
  const waiting = queued ? [...l.waiting, s.me.name] : l.waiting;

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-background safe-top animate-fade-up">
      <div className="flex items-center justify-between px-4 py-2">
        <button onClick={s.pop} className="press rounded-full bg-surface px-3 py-2 text-sm font-semibold">Chiudi</button>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="flex items-center gap-1 rounded-full bg-primary px-2 py-1"><span className="h-1.5 w-1.5 rounded-full bg-primary-foreground" />LIVE {fmt(secs)}</span>
          <span className="flex items-center gap-1 rounded-full bg-surface px-2 py-1"><Eye className="h-3 w-3" />{l.viewers + Math.floor(secs / 20)}</span>
        </div>
      </div>
      <p className="px-4 font-display text-xl font-bold">{l.title}</p>
      <div className="mx-auto mt-2 rounded-full bg-purple px-3 py-1 text-xs font-bold">Turno di {l.participants[active]}</div>
      <div className={`grid flex-1 place-content-center gap-4 px-4 py-4 ${l.participants.length > 2 ? "grid-cols-2" : "grid-cols-2"}`}>
        {l.participants.map((p, i) => (
          <button key={p} onClick={() => s.push({ k: "user", name: p })} className="flex flex-col items-center gap-2">
            {i === active ? <ProgressRing size={96} progress={prog} color="var(--purple)"><Avatar name={p} size={80} /></ProgressRing> : <div className="grid h-24 w-24 place-items-center opacity-70"><Avatar name={p} size={80} /></div>}
            <span className="flex h-4 items-center gap-1 text-sm font-semibold">{p}{i === active && <Wave playing bars={4} tall={12} color="bg-purple-light" />}</span>
          </button>
        ))}
      </div>
      <div className="mx-4 flex items-center gap-2 rounded-2xl bg-surface p-2">
        <Cover index={beatIdx(b)} title={b.title} size={34} rounded="rounded-lg" />
        <div className="flex-1"><p className="text-sm font-bold">{b.title}</p><p className="text-[11px] text-muted-foreground">{b.producer} · {b.bpm} BPM</p></div>
        <button onClick={() => setWaitSheet(true)} className="press flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold"><Users className="h-3.5 w-3.5" />{waiting.length} in attesa</button>
      </div>
      <div ref={listRef} className="no-scrollbar relative mx-4 mt-2 h-36 space-y-1.5 overflow-y-auto" style={{ maskImage: "linear-gradient(transparent, black 30%)" }}>
        {comments.map((c, i) => <p key={i} className="animate-fade-up text-sm"><span className={`font-semibold ${c.me ? "text-primary" : "text-purple-light"}`}>{c.u}</span> {c.t}</p>)}
      </div>
      <div className="pointer-events-none absolute bottom-28 right-6">{hearts.map((h) => <Heart key={h} className="absolute h-6 w-6 text-primary" fill="currentColor" style={{ animation: "br-float 1.4s ease-out forwards" }} />)}</div>
      <div className="flex items-center gap-2 px-4 pt-2 safe-bottom">
        <input value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Scrivi un commento…" className="min-w-0 flex-1 rounded-full bg-surface px-4 py-3 text-sm outline-none placeholder:text-muted-foreground" />
        <button onClick={send} aria-label="Invia" className="press grid h-11 w-11 place-items-center rounded-full bg-surface"><Send className="h-5 w-5" /></button>
        <button onClick={react} aria-label="Reazione" className="press grid h-11 w-11 place-items-center rounded-full bg-primary"><Heart className="h-5 w-5" fill="currentColor" /></button>
      </div>
      {waitSheet && (
        <Sheet onClose={() => setWaitSheet(false)} title="Persone in attesa">
          {waiting.length === 0 && <p className="py-4 text-sm text-muted-foreground">Nessuno in coda.</p>}
          {waiting.map((w, i) => (
            <div key={w} className="flex items-center gap-3 py-2">
              <span className="w-6 font-display font-bold text-muted-foreground">{i + 1}</span><Avatar name={w} size={40} />
              <span className={`flex-1 font-semibold ${w === s.me.name ? "text-primary" : ""}`}>{w === s.me.name ? "Tu" : w}</span>
            </div>
          ))}
          {l.open && !queued && <button onClick={() => { setQueued(true); s.toast(`Sei in coda: posizione ${l.waiting.length + 1}`); }} className="press mt-3 w-full rounded-full bg-primary py-3.5 font-semibold">Mettiti in attesa</button>}
        </Sheet>
      )}
    </div>
  );
}
