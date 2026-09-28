import { useEffect, useMemo, useRef, useState } from "react";
import {
  Home, AudioLines, Search, User, Bell, Play, Pause, Bookmark, X, ChevronLeft, QrCode, Users, Shuffle,
  Mic, MicOff, Video, VideoOff, PhoneOff, Music2, Check, ChevronDown, UserPlus, Radio,
} from "lucide-react";
import { BEATS, PLAYLISTS, GENRES, RANKING, FREESTYLERS, PRODUCERS, BUDDIES, ROOM_BEATS, type Beat } from "./data";
import { Logo, Cover, Avatar, Wave, SectionTitle } from "./ui";

type Tab = "home" | "rec" | "search" | "profile";
type Overlay =
  | { k: "genre"; g: string }
  | { k: "room" } | { k: "random" } | { k: "buddies" } | { k: "waiting" } | { k: "call" } | { k: "end"; secs: number }
  | null;

const idx = (b: Beat) => BEATS.findIndex((x) => x.id === b.id);
const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export default function BeatRoomApp() {
  const [splash, setSplash] = useState<"spin" | "move" | "done">("spin");
  const [tab, setTab] = useState<Tab>("home");
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [current, setCurrent] = useState<Beat | null>(null);
  const [playing, setPlaying] = useState(false);
  const [saved, setSaved] = useState<Set<string>>(new Set(["nosignal", "rosso"]));
  const [toast, setToast] = useState<string | null>(null);
  const [qr, setQr] = useState(false);
  const [callBeat, setCallBeat] = useState<Beat>(ROOM_BEATS[0]!);
  const [turnOn, setTurnOn] = useState(true);
  const toastT = useRef<number | undefined>(undefined);

  useEffect(() => {
    const a = window.setTimeout(() => setSplash("move"), 1500);
    const b = window.setTimeout(() => setSplash("done"), 2150);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);

  const showToast = (m: string) => {
    setToast(m);
    clearTimeout(toastT.current);
    toastT.current = window.setTimeout(() => setToast(null), 1800);
  };
  const play = (b: Beat) => {
    if (current?.id === b.id) setPlaying((p) => !p);
    else { setCurrent(b); setPlaying(true); }
  };
  const toggleSave = (b: Beat) => {
    setSaved((s) => {
      const n = new Set(s);
      if (n.has(b.id)) { n.delete(b.id); showToast("Rimosso dalla libreria"); }
      else { n.add(b.id); showToast("Aggiunto alla libreria"); }
      return n;
    });
  };
  const beatProps = { current, playing, saved, play, toggleSave };
  const inCall = overlay && ["call", "waiting", "random", "end"].includes(overlay.k);
  const showNav = !inCall && overlay?.k !== "buddies";

  return (
    <div className="flex min-h-screen items-center justify-center bg-background sm:bg-[radial-gradient(circle_at_50%_30%,var(--surface),var(--background))] sm:py-8">
      <div className="relative h-[100dvh] w-full overflow-hidden bg-background text-foreground sm:h-[844px] sm:w-[390px] sm:rounded-[48px] sm:border sm:border-border sm:shadow-2xl sm:ring-8 sm:ring-surface">
        {/* status bar */}
        <div className="absolute inset-x-0 top-0 z-40 flex h-11 items-center justify-between px-7 pt-1 text-xs font-semibold">
          <span>9:41</span>
          <span className="hidden h-6 w-28 rounded-full bg-background sm:block" />
          <span className="flex items-center gap-1"><Radio className="h-3.5 w-3.5" />5G ▮</span>
        </div>

        <div className={`h-full transition-opacity duration-500 ${splash === "done" ? "opacity-100" : "opacity-0"}`}>
          <div className="no-scrollbar h-full overflow-y-auto pb-40 pt-12">
            {tab === "home" && <HomeScreen {...beatProps} openGenre={(g) => setOverlay({ k: "genre", g })} />}
            {tab === "rec" && <RecScreen />}
            {tab === "search" && <SearchScreen />}
            {tab === "profile" && <ProfileScreen openQr={() => setQr(true)} />}
          </div>

          {overlay?.k === "genre" && (
            <Screen onBack={() => setOverlay(null)} title={overlay.g}>
              <p className="px-5 pb-4 text-sm text-muted-foreground">Beat selezionati per il tuo flow.</p>
              <div className="space-y-2 px-4 pb-40">
                {[...BEATS.filter((b) => b.genre === overlay.g), ...BEATS.filter((b) => b.genre !== overlay.g)].slice(0, 7).map((b) => (
                  <BeatRow key={b.id} b={b} {...beatProps} pill />
                ))}
              </div>
            </Screen>
          )}
          {overlay?.k === "room" && (
            <RoomChooser onBack={() => setOverlay(null)} onBuddy={() => setOverlay({ k: "buddies" })} onRandom={() => { setPlaying(false); setOverlay({ k: "random" }); }} />
          )}
          {overlay?.k === "buddies" && (
            <BuddiesScreen
              onBack={() => setOverlay({ k: "room" })}
              callBeat={callBeat} setCallBeat={setCallBeat} turnOn={turnOn} setTurnOn={setTurnOn}
              onStart={() => { setPlaying(false); setOverlay({ k: "waiting" }); }}
            />
          )}
          {overlay?.k === "random" && <RandomScreen onDone={() => { setCallBeat(ROOM_BEATS[0]!); setOverlay({ k: "call" }); }} onCancel={() => setOverlay({ k: "room" })} />}
          {overlay?.k === "waiting" && <WaitingScreen onDone={() => setOverlay({ k: "call" })} />}
          {overlay?.k === "call" && <CallScreen beat={callBeat} turnOn={turnOn} onEnd={(secs) => setOverlay({ k: "end", secs })} />}
          {overlay?.k === "end" && (
            <EndScreen beat={callBeat} secs={overlay.secs} toast={showToast}
              onHome={() => { setOverlay(null); setTab("home"); }} onNew={() => setOverlay({ k: "room" })} />
          )}

          {/* mini player */}
          {showNav && current && (
            <div className="absolute inset-x-3 bottom-[96px] z-30 flex items-center gap-3 rounded-2xl border border-border bg-surface/95 p-2 pr-3 backdrop-blur animate-fade-up">
              <Cover index={idx(current)} title={current.title} size={42} rounded="rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-sm font-bold">{current.title}</p>
                <p className="truncate text-xs text-muted-foreground">{current.producer}</p>
              </div>
              <Wave playing={playing} bars={10} />
              <button className="press grid h-9 w-9 place-items-center rounded-full bg-foreground text-background" onClick={() => setPlaying((p) => !p)}>
                {playing ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4 translate-x-px" fill="currentColor" />}
              </button>
              <button className="press text-muted-foreground" onClick={() => { setCurrent(null); setPlaying(false); }}><X className="h-4 w-4" /></button>
            </div>
          )}

          {showNav && (
            <nav className="absolute inset-x-0 bottom-0 z-30 border-t border-border bg-background/90 pb-5 pt-2 backdrop-blur">
              <div className="grid grid-cols-5 items-end">
                <NavBtn icon={Home} label="Home" active={tab === "home" && !overlay} onClick={() => { setOverlay(null); setTab("home"); }} />
                <NavBtn icon={AudioLines} label="Registra" active={tab === "rec" && !overlay} onClick={() => { setOverlay(null); setTab("rec"); }} />
                <div className="flex justify-center">
                  <button aria-label="Beat Room" onClick={() => setOverlay({ k: "room" })}
                    className={`press -mt-8 grid h-[68px] w-[68px] place-items-center rounded-full bg-foreground shadow-[0_8px_30px_-6px_var(--primary)] ${overlay?.k === "room" ? "ring-2 ring-primary ring-offset-4 ring-offset-background" : ""}`}>
                    <Logo className={`h-[62px] w-[62px] ${overlay?.k === "room" ? "animate-slow-spin" : ""}`} />
                  </button>
                </div>
                <NavBtn icon={Search} label="Cerca" active={tab === "search" && !overlay} onClick={() => { setOverlay(null); setTab("search"); }} />
                <NavBtn icon={User} label="Profilo" active={tab === "profile" && !overlay} onClick={() => { setOverlay(null); setTab("profile"); }} />
              </div>
            </nav>
          )}
        </div>

        {/* splash */}
        {splash !== "done" && (
          <div className="absolute inset-0 z-50">
            <div className={`absolute inset-0 bg-background transition-opacity duration-500 ${splash === "move" ? "opacity-0" : "opacity-100"}`} />
            <div
              className="absolute left-1/2 grid -translate-x-1/2 place-items-center rounded-full bg-foreground transition-all duration-[650ms] ease-[cubic-bezier(0.65,0,0.35,1)]"
              style={splash === "spin" ? { top: "calc(50% - 100px)", width: 200, height: 200 } : { top: "calc(100% - 25px - 68px - 2px)", width: 68, height: 68 }}
            >
              <Logo className="h-[92%] w-[92%]" style={{ animation: "br-spin 1.5s cubic-bezier(0.65,0,0.35,1) both" }} />
            </div>
          </div>
        )}

        {/* toast */}
        {toast && (
          <div className="absolute inset-x-0 top-14 z-50 flex justify-center">
            <div className="animate-toast-in flex items-center gap-2 rounded-full border border-border bg-surface-2 px-4 py-2 text-sm font-medium shadow-xl">
              <span className="h-2 w-2 rounded-full bg-primary" />{toast}
            </div>
          </div>
        )}

        {qr && <QrModal onClose={() => setQr(false)} />}
      </div>
    </div>
  );
}

function NavBtn({ icon: I, label, active, onClick }: { icon: typeof Home; label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="press flex flex-col items-center gap-1 py-1">
      <I className={`h-6 w-6 ${active ? "text-foreground" : "text-muted-foreground"}`} strokeWidth={active ? 2.4 : 1.8} />
      <span className={`h-1 w-1 rounded-full ${active ? "bg-primary" : "bg-transparent"}`} />
      <span className="sr-only">{label}</span>
    </button>
  );
}

function Screen({ title, onBack, children, right }: { title: string; onBack: () => void; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="no-scrollbar absolute inset-0 z-20 overflow-y-auto bg-background pt-12 animate-fade-up">
      <div className="flex items-center justify-between px-3 py-2">
        <button onClick={onBack} className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><ChevronLeft className="h-5 w-5" /></button>
        {right ?? <span className="w-10" />}
      </div>
      <h1 className="px-5 pb-2 pt-2 font-display text-3xl font-bold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

type BP = { current: Beat | null; playing: boolean; saved: Set<string>; play: (b: Beat) => void; toggleSave: (b: Beat) => void };

function BeatRow({ b, current, playing, saved, play, toggleSave, pill }: BP & { b: Beat; pill?: boolean }) {
  const on = current?.id === b.id && playing;
  return (
    <div className={`flex items-center gap-3 ${pill ? "rounded-2xl border border-border bg-surface p-2 pr-3" : "px-5 py-2"} ${current?.id === b.id ? "border-primary/40" : ""}`}>
      <Cover index={idx(b)} title={b.title} size={52} />
      <div className="min-w-0 flex-1">
        <p className={`truncate font-display font-bold ${current?.id === b.id ? "text-primary" : ""}`}>{b.title}</p>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Avatar name={b.producer} size={16} />
          <span className="truncate">{b.producer}</span><span>·</span><span>{b.bpm} BPM</span>
        </div>
      </div>
      {on && <Wave playing bars={5} tall={16} />}
      <button className="press p-1.5" onClick={() => toggleSave(b)} aria-label="Salva">
        <Bookmark className={`h-5 w-5 ${saved.has(b.id) ? "text-primary" : "text-muted-foreground"}`} fill={saved.has(b.id) ? "currentColor" : "none"} />
      </button>
      <button className={`press grid h-10 w-10 place-items-center rounded-full ${on ? "bg-primary text-primary-foreground" : "bg-foreground text-background"}`} onClick={() => play(b)}>
        {on ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4 translate-x-px" fill="currentColor" />}
      </button>
    </div>
  );
}

function HomeScreen(p: BP & { openGenre: (g: string) => void }) {
  return (
    <div className="animate-fade-up">
      <header className="flex items-center justify-between px-5 pb-5 pt-2">
        <div className="flex items-center gap-2">
          <Logo className="h-9 w-9" />
          <span className="font-display text-xl font-bold tracking-tight">Beat Room</span>
        </div>
        <div className="flex items-center gap-3">
          <button className="press relative grid h-10 w-10 place-items-center rounded-full bg-surface">
            <Bell className="h-5 w-5" /><span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary" />
          </button>
          <Avatar name="Stefano" size={40} />
        </div>
      </header>

      <div className="mx-5 mb-7 overflow-hidden rounded-3xl border border-border p-5" style={{ background: "radial-gradient(circle at 90% 0%, color-mix(in oklab, var(--primary) 55%, transparent), var(--surface) 60%)" }}>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Live ora</p>
        <p className="mt-2 font-display text-2xl font-bold leading-tight">312 freestyler<br />in Beat Room</p>
        <div className="mt-4 flex items-center justify-between">
          <div className="flex -space-x-2">{["Riko17", "Anto", "Kappa", "Leo"].map((n) => <Avatar key={n} name={n} size={30} />)}</div>
          <Wave playing bars={14} />
        </div>
      </div>

      <SectionTitle action="Vedi tutti">Beat salvati</SectionTitle>
      <div className="no-scrollbar mb-7 flex gap-3 overflow-x-auto px-5">
        {PLAYLISTS.map((pl, i) => (
          <button key={pl.id} className="press w-32 shrink-0 text-left">
            <Cover index={i + 2} title={pl.title} size={128} rounded="rounded-2xl" big />
            <p className="mt-2 truncate text-sm font-semibold">{pl.title}</p>
            <p className="text-xs text-muted-foreground">{pl.author}</p>
          </button>
        ))}
      </div>

      <SectionTitle>Per te</SectionTitle>
      <div className="mb-7">{BEATS.map((b) => <BeatRow key={b.id} b={b} {...p} />)}</div>

      <SectionTitle>Generi</SectionTitle>
      <div className="grid grid-cols-2 gap-3 px-5">
        {GENRES.map((g, i) => (
          <button key={g} onClick={() => p.openGenre(g)} className="press relative h-20 overflow-hidden rounded-2xl border border-border bg-surface p-3 text-left">
            <span className="font-display text-lg font-bold">{g}</span>
            <span className={`absolute -bottom-6 -right-6 h-16 w-16 rounded-full border-[6px] ${i % 2 ? "border-primary" : "border-surface-2"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

function RecScreen() {
  const [rec, setRec] = useState(false);
  const [t, setT] = useState(0);
  const [beat, setBeat] = useState<string>("NO SIGNAL");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!rec) return;
    const i = setInterval(() => setT((x) => x + 1), 1000);
    return () => clearInterval(i);
  }, [rec]);
  return (
    <div className="flex min-h-full flex-col px-5 animate-fade-up">
      <h1 className="pt-2 font-display text-3xl font-bold tracking-tight">Registra</h1>
      <p className="text-muted-foreground">Freestyle. Riascolta. Migliora.</p>

      <div className="relative mt-6">
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Scegli un beat</p>
        <button onClick={() => setOpen((o) => !o)} className="press flex w-full items-center gap-3 rounded-2xl border border-border bg-surface p-3">
          {beat === "Nessun beat" ? <div className="grid h-10 w-10 place-items-center rounded-lg bg-surface-2"><Music2 className="h-4 w-4" /></div>
            : <Cover index={BEATS.findIndex((b) => b.title === beat)} title={beat} size={40} rounded="rounded-lg" />}
          <span className="flex-1 text-left font-display font-bold">{beat}</span>
          <ChevronDown className={`h-5 w-5 transition ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <div className="absolute inset-x-0 top-full z-10 mt-2 overflow-hidden rounded-2xl border border-border bg-surface-2 animate-fade-up">
            {[...ROOM_BEATS.map((b) => b.title), "Nessun beat"].map((o) => (
              <button key={o} onClick={() => { setBeat(o); setOpen(false); }} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-accent">
                {o}{beat === o && <Check className="h-4 w-4 text-primary" />}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-8 py-10">
        <p className={`font-display text-5xl font-bold tabular-nums ${rec ? "text-primary" : ""}`}>{fmt(t)}</p>
        <Wave playing={rec} bars={28} tall={48} />
        <button onClick={() => { if (!rec) setT(0); setRec((r) => !r); }}
          className={`press grid h-36 w-36 place-items-center rounded-full bg-primary font-display text-2xl font-bold text-primary-foreground ${rec ? "animate-pulse-ring scale-95" : "glow-red"} transition-transform`}>
          {rec ? <span className="h-10 w-10 rounded-lg bg-primary-foreground" /> : "REC"}
        </button>
        <p className="text-sm text-muted-foreground">{rec ? "Registrazione in corso…" : "Tocca per iniziare"}</p>
      </div>
    </div>
  );
}

function SearchScreen() {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"f" | "p" | "c">("f");
  const f = (s: string) => s.toLowerCase().includes(q.toLowerCase());
  return (
    <div className="px-5 animate-fade-up">
      <h1 className="pt-2 font-display text-3xl font-bold tracking-tight">Cerca</h1>
      <div className="mt-4 flex items-center gap-2 rounded-2xl bg-surface px-4 py-3">
        <Search className="h-5 w-5 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca utenti, beat o producer" className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
      </div>
      <div className="mt-4 grid grid-cols-3 rounded-full bg-surface p-1 text-sm font-semibold">
        {([["f", "Freestyler"], ["p", "Producer"], ["c", "Classifica"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-full py-2 transition ${tab === k ? "bg-foreground text-background" : "text-muted-foreground"}`}>{l}</button>
        ))}
      </div>
      <div className="mt-4 space-y-1">
        {tab === "f" && FREESTYLERS.filter((u) => f(u.name)).map((u) => <UserRow key={u.name} name={u.name} info={u.info} />)}
        {tab === "p" && PRODUCERS.filter((u) => f(u.name)).map((u) => <UserRow key={u.name} name={"@" + u.name} info={u.info} />)}
        {tab === "c" && RANKING.filter(([n]) => f(n)).map(([n, pts], i) => (
          <div key={n} className={`flex items-center gap-3 rounded-2xl p-3 ${i < 3 ? "border bg-surface " + (i === 0 ? "border-primary" : "border-border") : ""}`}>
            <span className={`w-7 text-center font-display font-bold ${i === 0 ? "text-2xl text-primary" : i < 3 ? "text-xl" : "text-muted-foreground"}`}>{i + 1}</span>
            <Avatar name={n} size={i < 3 ? 48 : 40} active={i === 0} />
            <span className={`flex-1 font-semibold ${i < 3 ? "font-display text-lg" : ""}`}>{n}</span>
            <span className="text-sm tabular-nums text-muted-foreground">{pts.toLocaleString("it-IT")} pt</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function UserRow({ name, info }: { name: string; info: string }) {
  const [follow, setFollow] = useState(false);
  return (
    <div className="flex items-center gap-3 py-2.5">
      <Avatar name={name} />
      <div className="min-w-0 flex-1"><p className="truncate font-semibold">{name}</p><p className="truncate text-xs text-muted-foreground">{info}</p></div>
      <button onClick={() => setFollow((x) => !x)} className={`press rounded-full px-4 py-1.5 text-xs font-semibold ${follow ? "bg-surface-2 text-foreground" : "bg-primary text-primary-foreground"}`}>{follow ? "Segui già" : "Segui"}</button>
    </div>
  );
}

function ProfileScreen({ openQr }: { openQr: () => void }) {
  const [t, setT] = useState(0);
  return (
    <div className="animate-fade-up">
      <div className="flex justify-end px-5 pt-2">
        <button onClick={openQr} className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><QrCode className="h-5 w-5" /></button>
      </div>
      <div className="flex flex-col items-center px-5">
        <Avatar name="Stefano" size={96} active />
        <h1 className="mt-3 font-display text-2xl font-bold">Stefano</h1>
        <p className="text-muted-foreground">@stefano.wav</p>
        <div className="mt-6 grid w-full grid-cols-3 rounded-2xl border border-border bg-surface py-4 text-center">
          {[["24 h", "Ore freestyle"], ["128", "Follower"], ["84", "Seguiti"]].map(([v, l], i) => (
            <div key={l} className={i === 1 ? "border-x border-border" : ""}><p className={`font-display text-xl font-bold ${i === 0 ? "text-primary" : ""}`}>{v}</p><p className="text-xs text-muted-foreground">{l}</p></div>
          ))}
        </div>
      </div>
      <div className="mt-6 flex border-b border-border px-5 text-sm font-semibold">
        {["Pubblicazioni", "Salvati", "Download"].map((l, i) => (
          <button key={l} onClick={() => setT(i)} className={`flex-1 border-b-2 pb-3 ${t === i ? "border-primary text-foreground" : "border-transparent text-muted-foreground"}`}>{l}</button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1 p-1">
        {Array.from({ length: 9 }).map((_, i) => {
          const b = BEATS[(i + t * 3) % BEATS.length]!;
          return (
            <div key={i} className="relative aspect-square">
              <Cover index={i + t} title={t === 0 ? `Session #${24 - i}` : b.title} size="100%" rounded="rounded-md" />
              {t === 0 && <span className="absolute bottom-1.5 left-2 flex items-center gap-1 text-[10px] font-semibold"><Play className="h-3 w-3" fill="currentColor" />{fmt(62 + i * 17)}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function QrModal({ onClose }: { onClose: () => void }) {
  const cells = useMemo(() => Array.from({ length: 21 * 21 }, (_, i) => ((i * 7919) % 13) % 3 === 0 || (i * 31) % 7 === 1), []);
  const finder = (r: number, c: number) => [[0, 0], [0, 14], [14, 0]].some(([y, x]) => r >= y && r < y + 7 && c >= x && c < x + 7);
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/80 p-6 backdrop-blur-sm animate-fade-up" onClick={onClose}>
      <div className="w-full rounded-3xl border border-border bg-surface p-6 text-center" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-display text-2xl font-bold">Il tuo Beat Room</h2>
        <p className="mt-1 text-sm text-muted-foreground">Fatti aggiungere dai tuoi amici</p>
        <div className="relative mx-auto mt-5 grid aspect-square w-56 grid-cols-[repeat(21,1fr)] gap-0 rounded-2xl bg-foreground p-3">
          {cells.map((on, i) => {
            const r = Math.floor(i / 21), c = i % 21;
            let fill = on;
            if (finder(r, c)) {
              const [y, x] = (r < 7 ? (c < 7 ? [0, 0] : [0, 14]) : [14, 0]) as [number, number];
              const dr = r - y, dc = c - x;
              fill = dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
            }
            return <span key={i} className={fill ? "bg-background" : ""} />;
          })}
          <div className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-foreground"><Logo className="h-12 w-12" /></div>
        </div>
        <p className="mt-4 font-display font-bold">@stefano.wav</p>
        <button onClick={onClose} className="press mt-5 w-full rounded-full bg-primary py-3.5 font-semibold text-primary-foreground">Chiudi</button>
      </div>
    </div>
  );
}

function RoomChooser({ onBack, onBuddy, onRandom }: { onBack: () => void; onBuddy: () => void; onRandom: () => void }) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-background px-5 pb-32 pt-12 animate-fade-up">
      <button onClick={onBack} className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><X className="h-5 w-5" /></button>
      <h1 className="mt-6 font-display text-3xl font-bold leading-tight tracking-tight">Con chi vuoi fare freestyle?</h1>
      <p className="mt-2 text-muted-foreground">Scegli come iniziare la tua Beat Room</p>
      <div className="mt-8 grid flex-1 grid-rows-2 gap-4">
        {[
          { I: Users, t: "Buddy", d: "Freestyle con i tuoi amici.", on: onBuddy, red: false },
          { I: Shuffle, t: "Random", d: "Trova subito un freestyler.", on: onRandom, red: true },
        ].map(({ I, t, d, on, red }) => (
          <button key={t} onClick={on} className={`press relative flex flex-col justify-end overflow-hidden rounded-3xl border p-5 text-left ${red ? "border-primary/60" : "border-border"}`}
            style={{ background: red ? "radial-gradient(circle at 100% 0%, color-mix(in oklab, var(--primary) 70%, transparent), var(--surface) 65%)" : "var(--surface)" }}>
            <div className={`absolute right-5 top-5 grid h-14 w-14 place-items-center rounded-full ${red ? "bg-primary" : "bg-foreground text-background"}`}><I className="h-6 w-6" /></div>
            <p className="font-display text-3xl font-bold">{t}</p>
            <p className="text-muted-foreground">{d}</p>
          </button>
        ))}
      </div>
      <p className="mt-6 text-center font-display text-sm font-semibold uppercase tracking-[0.35em] text-muted-foreground">Beat the <span className="text-primary">distance.</span></p>
    </div>
  );
}

function BuddiesScreen({ onBack, onStart, callBeat, setCallBeat, turnOn, setTurnOn }: {
  onBack: () => void; onStart: () => void; callBeat: Beat; setCallBeat: (b: Beat) => void; turnOn: boolean; setTurnOn: (v: boolean) => void;
}) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [sheet, setSheet] = useState(false);
  const list = BUDDIES.filter((b) => b.name.toLowerCase().includes(q.toLowerCase()));
  const toggle = (n: string) => setSel((s) => { const x = new Set(s); x.has(n) ? x.delete(n) : x.add(n); return x; });
  return (
    <Screen title="I miei Buddy" onBack={onBack}>
      <div className="mx-5 mt-2 flex items-center gap-2 rounded-2xl bg-surface px-4 py-3">
        <Search className="h-5 w-5 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca Buddy" className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
      </div>
      <div className="px-5 pb-36 pt-2">
        {list.map((b) => (
          <button key={b.name} onClick={() => toggle(b.name)} className="flex w-full items-center gap-3 py-2.5 text-left">
            <div className="relative"><Avatar name={b.name} />{b.online && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-background bg-primary" />}</div>
            <div className="flex-1"><p className="font-semibold">{b.name}</p><p className={`text-xs ${b.online ? "text-foreground/80" : "text-muted-foreground"}`}>{b.online ? "Online" : "Offline"}</p></div>
            <span className={`grid h-6 w-6 place-items-center rounded-md border-2 transition ${sel.has(b.name) ? "border-primary bg-primary" : "border-muted-foreground/50"}`}>{sel.has(b.name) && <Check className="h-4 w-4" strokeWidth={3} />}</span>
          </button>
        ))}
        {list.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Nessun Buddy trovato</p>}
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 flex gap-3 border-t border-border bg-background/95 p-4 pb-7 backdrop-blur sm:absolute">
        <button onClick={() => setSel(sel.size === BUDDIES.length ? new Set() : new Set(BUDDIES.map((b) => b.name)))} className="press flex-1 rounded-full bg-surface py-3.5 font-semibold">
          {sel.size === BUDDIES.length ? "Deseleziona" : "Seleziona tutti"}
        </button>
        <button disabled={!sel.size} onClick={() => setSheet(true)} className={`press flex-1 rounded-full py-3.5 font-semibold transition ${sel.size ? "bg-primary text-primary-foreground" : "bg-surface-2 text-muted-foreground"}`}>
          Invita{sel.size ? ` (${sel.size})` : ""}
        </button>
      </div>
      {sheet && (
        <div className="fixed inset-0 z-40 flex items-end bg-background/70 sm:absolute" onClick={() => setSheet(false)}>
          <div className="w-full rounded-t-3xl border-t border-border bg-surface p-5 pb-8 animate-sheet-up" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-muted-foreground/40" />
            <h2 className="font-display text-2xl font-bold">Prepara la Beat Room</h2>
            <div className="mt-2 flex -space-x-2">{[...sel].slice(0, 5).map((n) => <Avatar key={n} name={n} size={28} />)}</div>
            <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Beat</p>
            <div className="grid grid-cols-2 gap-2">
              {ROOM_BEATS.map((b) => (
                <button key={b.id} onClick={() => setCallBeat(b)} className={`press flex items-center gap-2 rounded-xl border p-2 text-left ${callBeat.id === b.id ? "border-primary bg-primary/10" : "border-border"}`}>
                  <Cover index={idx(b)} title={b.title} size={36} rounded="rounded-lg" />
                  <div className="min-w-0"><p className="truncate text-sm font-bold">{b.title}</p><p className="text-[11px] text-muted-foreground">{b.bpm} BPM</p></div>
                </button>
              ))}
            </div>
            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-surface-2 p-4">
              <div className="flex-1"><p className="font-semibold">Mostra indicatore del turno</p><p className="text-xs text-muted-foreground">Alterna automaticamente il turno durante il freestyle.</p></div>
              <button onClick={() => setTurnOn(!turnOn)} className={`relative h-7 w-12 shrink-0 rounded-full transition ${turnOn ? "bg-primary" : "bg-muted-foreground/40"}`}>
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-foreground transition-all ${turnOn ? "left-6" : "left-1"}`} />
              </button>
            </div>
            <button onClick={onStart} className="press glow-red mt-5 w-full rounded-full bg-primary py-4 font-display text-lg font-bold text-primary-foreground">Inizia</button>
          </div>
        </div>
      )}
    </Screen>
  );
}

function LoaderLogo() {
  return (
    <div className="relative grid h-44 w-44 place-items-center">
      <span className="absolute inset-0 rounded-full animate-pulse-ring" />
      <div className="grid h-40 w-40 place-items-center rounded-full bg-foreground"><Logo className="h-[150px] w-[150px] animate-slow-spin" /></div>
    </div>
  );
}

function RandomScreen({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const ts = [800, 1600, 3400, 4400].map((ms, i) => window.setTimeout(() => (i === 3 ? onDone() : setStep(i + 1)), ms));
    return () => ts.forEach(clearTimeout);
  }, [onDone]);
  const texts = ["Cerchiamo qualcuno con cui farti freestyle…", "Cerchiamo il beat giusto…"];
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center bg-background px-6 pt-14 animate-fade-up">
      <div className="flex w-full items-center justify-between">
        <button onClick={onCancel} className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><X className="h-5 w-5" /></button>
        <span className="font-display font-bold">Trova un freestyler</span><span className="w-10" />
      </div>
      {step < 2 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-10">
          <LoaderLogo />
          <p key={step} className="text-center text-lg animate-fade-up">{texts[step]}</p>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 animate-fade-up">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">Match trovato</p>
          <div className="animate-pulse-ring rounded-full"><Avatar name="Simon17" size={128} active /></div>
          <p className="font-display text-3xl font-bold">Simon17</p>
          <p className="text-muted-foreground">Pronto a freestyle</p>
          <div className="flex gap-2 text-xs">{["Old School", "92 BPM", "Livello intermedio"].map((t) => <span key={t} className="rounded-full border border-border bg-surface px-3 py-1.5">{t}</span>)}</div>
          <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">{step === 3 ? <><Wave playing bars={4} tall={12} />Connessione…</> : " "}</p>
        </div>
      )}
    </div>
  );
}

function WaitingScreen({ onDone }: { onDone: () => void }) {
  useEffect(() => { const t = window.setTimeout(onDone, 1500); return () => clearTimeout(t); }, [onDone]);
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-10 bg-background animate-fade-up">
      <LoaderLogo />
      <p className="text-lg">In attesa dei Buddy…</p>
    </div>
  );
}

function CallScreen({ beat, turnOn, onEnd }: { beat: Beat; turnOn: boolean; onEnd: (s: number) => void }) {
  const [secs, setSecs] = useState(18);
  const [mine, setMine] = useState(false);
  const [muted, setMuted] = useState(false);
  const [video, setVideo] = useState(false);
  const [beatOn, setBeatOn] = useState(true);
  useEffect(() => { const i = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(i); }, []);
  useEffect(() => { if (secs % 20 === 0) setMine((m) => !m); }, [secs]);
  const other = "Simon17";

  const TurnPill = turnOn && (
    <button onClick={() => setMine((m) => !m)} className={`press mx-auto flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition-colors ${mine ? "bg-primary text-primary-foreground" : "bg-foreground text-background"}`}>
      <span className={`h-2 w-2 rounded-full ${mine ? "bg-primary-foreground" : "bg-primary"} animate-pulse`} />
      {mine ? "È il tuo turno" : `Turno di ${other}`}
    </button>
  );

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-background pt-12">
      {video && (
        <div className="absolute inset-0 animate-fade-up" style={{ background: "radial-gradient(ellipse at 50% 35%, var(--surface-2), var(--background) 75%)" }}>
          <div className="absolute left-1/2 top-[24%] h-40 w-40 -translate-x-1/2 rounded-full bg-muted/80" />
          <div className="absolute bottom-0 left-1/2 h-[42%] w-[85%] -translate-x-1/2 rounded-t-[50%] bg-muted/80" />
          <div className={`absolute inset-0 border-4 transition-colors ${!mine ? "border-primary/70" : "border-transparent"}`} />
          <span className="absolute bottom-48 left-5 rounded-full bg-background/60 px-3 py-1 text-sm font-semibold backdrop-blur">{other}</span>
          <div className={`absolute right-4 top-28 h-40 w-28 overflow-hidden rounded-2xl border-2 bg-surface ${mine ? "border-primary glow-red" : "border-border"}`}>
            <div className="absolute left-1/2 top-8 h-12 w-12 -translate-x-1/2 rounded-full bg-surface-2" />
            <div className="absolute bottom-0 left-1/2 h-16 w-24 -translate-x-1/2 rounded-t-full bg-surface-2" />
            <span className="absolute bottom-1.5 left-2 text-xs font-semibold">Tu</span>
          </div>
        </div>
      )}

      <div className="relative z-10 flex items-center justify-between px-5 py-2">
        <div className="flex items-center gap-2"><Logo className="h-7 w-7" /><span className="font-display font-bold">Beat Room</span></div>
        <span className="flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-sm tabular-nums"><span className="h-2 w-2 rounded-full bg-primary" />{fmt(secs)}</span>
      </div>
      <div className="relative z-10 mt-2">{TurnPill}</div>

      {!video ? (
        <div className="flex flex-1 flex-col items-center justify-evenly">
          <CallAvatar name={other} label={other} active={!mine} />
          <div className="h-px w-40 bg-border" />
          <CallAvatar name="Stefano" label={muted ? "Tu · muto" : "Tu"} active={mine && !muted} />
        </div>
      ) : <div className="flex-1" />}

      <div className="relative z-10 mx-4 mb-3 flex items-center gap-3 rounded-2xl border border-border bg-surface/90 p-2.5 backdrop-blur">
        <Cover index={idx(beat)} title={beat.title} size={40} rounded="rounded-lg" />
        <div className="min-w-0"><p className="font-display text-sm font-bold">{beat.title}</p><p className="text-xs text-muted-foreground">{beat.bpm} BPM</p></div>
        <Wave playing={beatOn} bars={16} className="flex-1 justify-center" />
        <button onClick={() => setBeatOn((b) => !b)} className="press grid h-9 w-9 place-items-center rounded-full bg-foreground text-background">
          {beatOn ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4" fill="currentColor" />}
        </button>
      </div>
      <div className="relative z-10 flex items-center justify-around px-6 pb-9 pt-2">
        <CtlBtn on={muted} onClick={() => setMuted((m) => !m)}>{muted ? <MicOff /> : <Mic />}</CtlBtn>
        <CtlBtn on={video} onClick={() => setVideo((v) => !v)}>{video ? <Video /> : <VideoOff />}</CtlBtn>
        <CtlBtn on={!beatOn} onClick={() => setBeatOn((b) => !b)}><Music2 /></CtlBtn>
        <button onClick={() => onEnd(secs)} className="press grid h-16 w-16 place-items-center rounded-full bg-primary text-primary-foreground glow-red"><PhoneOff /></button>
      </div>
    </div>
  );
}

function CallAvatar({ name, label, active }: { name: string; label: string; active: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className={`rounded-full p-1.5 transition-all duration-500 ${active ? "animate-pulse-ring bg-primary/20 ring-2 ring-primary" : "ring-1 ring-border"}`}>
        <Avatar name={name} size={132} className={active ? "!ring-primary" : ""} />
      </div>
      <div className="flex h-6 items-center gap-2">
        <span className="font-display text-lg font-bold">{label}</span>
        {active && <Wave playing bars={6} tall={16} />}
      </div>
    </div>
  );
}

function CtlBtn({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`press grid h-14 w-14 place-items-center rounded-full transition ${on ? "bg-foreground text-background" : "bg-surface-2 text-foreground"}`}>{children}</button>
  );
}

function EndScreen({ beat, secs, onHome, onNew, toast }: { beat: Beat; secs: number; onHome: () => void; onNew: () => void; toast: (m: string) => void }) {
  const [added, setAdded] = useState(false);
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center bg-background px-6 pb-10 pt-20 animate-fade-up">
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">Beat the distance</p>
      <h1 className="mt-2 font-display text-3xl font-bold">Sessione terminata</h1>
      <div className="mt-8"><Avatar name="Simon17" size={112} active /></div>
      <p className="mt-3 font-display text-2xl font-bold">Simon17</p>
      <div className="mt-8 grid w-full grid-cols-2 gap-3">
        <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted-foreground">Durata</p><p className="font-display text-2xl font-bold tabular-nums">{secs > 60 ? fmt(secs) : "03:42"}</p></div>
        <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted-foreground">Beat</p><p className="truncate font-display text-2xl font-bold">{beat.title}</p></div>
      </div>
      <button onClick={() => { if (!added) toast("Simon17 aggiunto ai Buddy"); setAdded(true); }} className="press mt-4 flex items-center gap-2 text-sm font-semibold">
        {added ? <Check className="h-4 w-4 text-primary" /> : <UserPlus className="h-4 w-4" />}{added ? "Aggiunto ai Buddy" : "Aggiungi ai Buddy"}
      </button>
      <div className="mt-auto w-full space-y-3">
        <button onClick={onNew} className="press glow-red w-full rounded-full bg-primary py-4 font-display text-lg font-bold text-primary-foreground">Nuova Beat Room</button>
        <button onClick={onHome} className="press w-full rounded-full bg-surface py-4 font-semibold">Torna alla Home</button>
      </div>
    </div>
  );
}
