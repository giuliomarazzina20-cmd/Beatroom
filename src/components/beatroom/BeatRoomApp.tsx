import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Home, AudioLines, Search, User, X, Link2, Mail, MessageCircle, Send, Instagram, Copy, Smartphone } from "lucide-react";
import { INITIAL_BUDDIES, MY_SESSIONS, FOLLOWING, baseRating, type Beat, type Session, type BeatRatingRec, type UserRatingRec } from "./data";
import { StoreCtx, type Scr, type Store, type Tab, type Me, type Buddy } from "./store";
import { Logo, Cover, Wave, PlayBtn, Sheet, beatIdx } from "./ui";
import { HomeScreen, GenreScreen, PlaylistScreen, NotificationsScreen, LivesScreen, LiveScreen } from "./screens-home";
import { SearchScreen, ProfileScreen, UserProfile, ProducerProfile, FollowsScreen, EditProfile, SessionPlayer } from "./screens-social";
import { RecScreen } from "./screens-rec";
import { Onboarding } from "./screens-auth";
import { RoomChooser, BuddiesScreen, Preflight, RandomScreen, WaitingScreen, CallScreen, EndScreen } from "./screens-room";

const FULLSCREEN = ["preflight", "random", "waiting", "call", "end", "buddies", "live"];

export default function BeatRoomApp() {
  const [splash, setSplash] = useState<"on" | "fade" | "done">("on");
  const [tab, setTab] = useState<Tab>("home");
  const [profileTab, setProfileTab] = useState(0);
  const [stack, setStack] = useState<Scr[]>([]);
  const [current, setCurrent] = useState<Beat | null>(null);
  const [playing, setPlaying] = useState(false);
  const [saved, setSaved] = useState<Set<string>>(new Set(["nosignal", "rosso", "midnightrun", "purplesmoke"]));
  const [downloads, setDownloads] = useState<Set<string>>(new Set(["nightline", "concretedreams"]));
  const [downloading, setDownloading] = useState<string | null>(null);
  const [savedSessions, setSavedSessions] = useState<Set<string>>(new Set(["x1", "x2"]));
  const [following, setFollowing] = useState<Set<string>>(new Set(FOLLOWING));
  const [buddies, setBuddies] = useState<Buddy[]>(INITIAL_BUDDIES);
  const [me, setMe] = useState<Me | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [mySessions, setMySessions] = useState<Session[]>([]);
  const [beatRatings, setBeatRatings] = useState<BeatRatingRec[]>([]);
  const [userRatings, setUserRatings] = useState<UserRatingRec[]>([]);
  const logoRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [share, setShare] = useState(false);
  const toastT = useRef<number | undefined>(undefined);

  // Caricamento dati locali (localStorage)
  useEffect(() => {
    const get = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
    const p = get<Me>("br_profile");
    if (p) setMe(p);
    setMySessions(get<Session[]>("br_sessions") ?? []);
    const sv = get<string[]>("br_saved_beats"); if (sv) setSaved(new Set(sv));
    const dl = get<string[]>("br_downloads"); if (dl) setDownloads(new Set(dl));
    const ss = get<string[]>("br_saved_sessions"); if (ss) setSavedSessions(new Set(ss));
    const fo = get<string[]>("br_following"); if (fo) setFollowing(new Set(fo));
    const bu = get<Buddy[]>("br_buddies"); if (bu) setBuddies(bu);
    const r = get<{ beats: BeatRatingRec[]; users: UserRatingRec[] }>("br_ratings"); if (r) { setBeatRatings(r.beats); setUserRatings(r.users); }
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    const put = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* quota */ } };
    if (me) put("br_profile", me);
    put("br_sessions", mySessions); put("br_saved_beats", [...saved]); put("br_downloads", [...downloads]);
    put("br_saved_sessions", [...savedSessions]); put("br_following", [...following]); put("br_buddies", buddies);
    put("br_ratings", { beats: beatRatings, users: userRatings });
  }, [hydrated, me, mySessions, saved, downloads, savedSessions, following, buddies, beatRatings, userRatings]);

  // Splash: il logo ruota, poi vola nella posizione del logo dell'header
  useEffect(() => {
    if (!hydrated) return;
    const el = logoRef.current, bg = bgRef.current;
    if (!el || !bg) return;
    let cancelled = false;
    const spin = el.animate([{ transform: "rotate(-200deg) scale(0.7)", opacity: 0 }, { transform: "rotate(10deg) scale(1.03)", opacity: 1, offset: 0.7 }, { transform: "rotate(0deg) scale(1)", opacity: 1 }], { duration: 480, easing: "cubic-bezier(0.22,1,0.36,1)", fill: "forwards" });
    spin.onfinish = () => {
      if (cancelled) return;
      const target = [...document.querySelectorAll<HTMLElement>("[data-splash-target]")].find((t) => t.getBoundingClientRect().width > 0);
      setSplash("fade");
      bg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: "ease-out", fill: "forwards" });
      if (!target) { el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" }).onfinish = () => setSplash("done"); return; }
      const a = el.getBoundingClientRect(), b = target.getBoundingClientRect();
      const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2), sc = b.width / a.width;
      const move = el.animate([{ transform: "translate(0,0) scale(1)" }, { transform: `translate(${dx}px, ${dy}px) scale(${sc})` }], { duration: 420, easing: "cubic-bezier(0.65,0,0.35,1)", fill: "forwards" });
      move.onfinish = () => { if (!cancelled) setSplash("done"); };
    };
    return () => { cancelled = true; };
  }, [hydrated]);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    clearTimeout(toastT.current);
    toastT.current = window.setTimeout(() => setToastMsg(null), 1900);
  }, []);

  const store: Store = useMemo(() => ({
    tab, profileTab, setProfileTab,
    goTab: (t, pt) => { setStack([]); setTab(t); if (pt !== undefined) setProfileTab(pt); },
    push: (s) => setStack((x) => [...x, s]),
    pop: () => setStack((x) => x.slice(0, -1)),
    replace: (s) => setStack((x) => [...x.slice(0, -1), s]),
    reset: () => setStack([]),
    current, playing,
    play: (b) => { if (current?.id === b.id) setPlaying((p) => !p); else { setCurrent(b); setPlaying(true); } },
    setPlaying, stop: () => { setCurrent(null); setPlaying(false); },
    saved,
    toggleSave: (b) => setSaved((s) => { const n = new Set(s); if (n.has(b.id)) { n.delete(b.id); toast("Rimosso dalla libreria"); } else { n.add(b.id); toast("Beat salvato"); } return n; }),
    downloads, downloading,
    download: (b) => {
      if (downloads.has(b.id)) { setDownloads((d) => { const n = new Set(d); n.delete(b.id); return n; }); toast("Download rimosso"); return; }
      setDownloading(b.id);
      window.setTimeout(() => { setDownloads((d) => new Set(d).add(b.id)); setDownloading(null); toast("Download completato"); }, 1100);
    },
    savedSessions,
    toggleSaveSession: (id) => setSavedSessions((s) => { const n = new Set(s); if (n.has(id)) { n.delete(id); toast("Rimossa dai salvati"); } else { n.add(id); toast("Sessione salvata"); } return n; }),
    following,
    toggleFollow: (n) => setFollowing((s) => { const x = new Set(s); if (x.has(n)) x.delete(n); else { x.add(n); toast(`Ora segui ${n}`); } return x; }),
    buddies,
    addBuddy: (n) => { setBuddies((b) => (b.some((x) => x.name === n) ? b : [{ name: n, online: true }, ...b])); setFollowing((s) => new Set(s).add(n)); toast("Buddy aggiunto: vi seguite a vicenda"); },
    me: me ?? { name: "", username: "", bio: "", genres: [], instagram: "", photo: null }, setMe, mySessions,
    recordRatings: ({ sessionId, beat, beatValue, user, userValue }) => {
      const date = new Date().toISOString();
      if (beatValue) setBeatRatings((r) => [...r.filter((x) => x.sessionId !== sessionId), { beatId: beat.id, title: beat.title, producer: beat.producer, value: beatValue, sessionId, date }]);
      if (user && userValue) setUserRatings((r) => [...r.filter((x) => x.sessionId !== sessionId), { username: user, value: userValue, sessionId, date }]);
    },
    beatRating: (b) => { const base = baseRating(b.id); const mine = beatRatings.filter((r) => r.beatId === b.id); const count = base.count + mine.length; return { avg: (base.avg * base.count + mine.reduce((a, r) => a + r.value, 0)) / count, count }; },
    userRating: (n) => { const base = baseRating("u:" + n); const mine = userRatings.filter((r) => r.username === n); const count = base.count + mine.length; return { avg: (base.avg * base.count + mine.reduce((a, r) => a + r.value, 0)) / count, count }; },
    logout: () => { ["br_profile", "br_sessions", "br_ratings", "br_saved_beats", "br_downloads", "br_saved_sessions", "br_following", "br_buddies"].forEach((k) => localStorage.removeItem(k)); window.location.reload(); },
    addSession: (s) => setMySessions((x) => (x.some((y) => y.id === s.id) ? x : [s, ...x])),
    toast,
    openShare: async () => {
      const url = `https://beatroom.app/u/${me?.username}`;
      if (typeof navigator !== "undefined" && navigator.share) {
        try { await navigator.share({ title: "Beat Room", text: `Fai freestyle con me su Beat Room: @${me?.username}`, url }); return; } catch { /* annullato: fallback */ }
      }
      setShare(true);
    },
  }), [tab, profileTab, current, playing, saved, downloads, downloading, savedSessions, following, buddies, me, mySessions, beatRatings, userRatings, toast]);

  const top = stack[stack.length - 1];
  const showNav = !!me && (!top || !FULLSCREEN.includes(top.k));

  const renderScr = (s: Scr) => {
    switch (s.k) {
      case "genre": return <GenreScreen g={s.g} />;
      case "playlist": return <PlaylistScreen id={s.id} />;
      case "notifs": return <NotificationsScreen />;
      case "lives": return <LivesScreen />;
      case "live": return <LiveScreen id={s.id} />;
      case "user": return <UserProfile name={s.name} />;
      case "producer": return <ProducerProfile name={s.name} />;
      case "edit": return <EditProfile />;
      case "follows": return <FollowsScreen mode={s.mode} />;
      case "session": return <SessionPlayer s={s.s} />;
      case "room": return <RoomChooser />;
      case "buddies": return <BuddiesScreen />;
      case "preflight": return <Preflight cfg={s.cfg} />;
      case "random": return <RandomScreen cfg={s.cfg} />;
      case "waiting": return <WaitingScreen cfg={s.cfg} />;
      case "call": return <CallScreen cfg={s.cfg} />;
      case "end": return <EndScreen sum={s.sum} />;
    }
  };
  const nav = (t: Tab) => store.goTab(t);

  return (
    <StoreCtx.Provider value={store}>
      <div className={`relative h-[100dvh] w-full max-w-full overflow-hidden bg-background text-foreground lg:flex ${splash !== "done" ? "splashing" : ""}`}>
        {showNav && (
          <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-surface/40 px-4 py-6 lg:flex xl:w-64">
            <div className="mb-8 flex items-center gap-2 px-2"><Logo splashTarget className="h-9 w-9" /><span className="font-display text-xl font-bold tracking-tight">Beat Room</span></div>
            <nav className="flex flex-col gap-1">
              <SideBtn icon={Home} label="Home" active={tab === "home" && !top} onClick={() => nav("home")} />
              <SideBtn icon={AudioLines} label="Registra" active={tab === "rec" && !top} onClick={() => nav("rec")} />
              <button onClick={() => { if (top?.k !== "room") store.push({ k: "room" }); }}
                className={`press my-2 flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-left font-display font-bold transition hover:bg-surface-2 ${top?.k === "room" ? "border-primary bg-primary/15" : "border-border bg-surface"}`}>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-foreground shadow-[0_6px_20px_-6px_var(--primary)]"><Logo className={`h-8 w-8 ${top?.k === "room" ? "animate-slow-spin" : ""}`} /></span>Beat Room
              </button>
              <SideBtn icon={Search} label="Cerca" active={tab === "search" && !top} onClick={() => nav("search")} />
              <SideBtn icon={User} label="Profilo" active={tab === "profile" && !top} onClick={() => nav("profile")} />
            </nav>
            <p className="mt-auto px-2 font-display text-[11px] font-semibold uppercase tracking-[0.3em] text-muted-foreground">Beat the <span className="text-primary">distance.</span></p>
          </aside>
        )}
        <div className={`relative h-full min-w-0 flex-1 transition-opacity duration-300 ${splash === "on" ? "opacity-0" : "opacity-100"}`}>
          {hydrated && !me && <Onboarding onDone={(m) => { setMe(m); setMySessions(MY_SESSIONS.map((x) => ({ ...x, participants: x.participants.map((p) => (p === "Stefano" ? m.name : p)) }))); }} />}
          {me && <div className="no-scrollbar h-full overflow-y-auto overflow-x-hidden overscroll-x-none pb-44 safe-top lg:pb-28">
            <div className="mx-auto w-full max-w-[1320px]">
              {tab === "home" && <HomeScreen />}
              {tab === "rec" && <RecScreen />}
              {tab === "search" && <SearchScreen />}
              {tab === "profile" && <ProfileScreen />}
            </div>
          </div>}

          {stack.map((s, i) => <div key={i} className={i === stack.length - 1 ? "" : "hidden"}>{renderScr(s)}</div>)}

          {showNav && current && (
            <div className="absolute inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+88px)] z-30 flex items-center gap-3 rounded-2xl border border-border bg-surface/95 p-2 pr-3 backdrop-blur animate-fade-up md:inset-x-auto md:right-6 md:w-[420px] lg:bottom-6">
              <Cover index={beatIdx(current)} title={current.title} size={42} rounded="rounded-lg" />
              <button onClick={() => store.push({ k: "producer", name: current.producer })} className="min-w-0 flex-1 text-left">
                <p className="truncate font-display text-sm font-bold">{current.title}</p>
                <p className="truncate text-xs text-muted-foreground">{current.producer}</p>
              </button>
              <Wave playing={playing} bars={10} />
              <PlayBtn on={playing} onClick={() => setPlaying((p) => !p)} size={36} />
              <button aria-label="Chiudi player" className="press text-muted-foreground" onClick={store.stop}><X className="h-4 w-4" /></button>
            </div>
          )}

          {showNav && (
            <nav className="absolute inset-x-0 bottom-0 z-30 border-t border-border bg-background/90 pt-2 backdrop-blur lg:hidden" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}>
              <div className="mx-auto grid max-w-xl grid-cols-5 items-end">
                <NavBtn icon={Home} label="Home" active={tab === "home" && !top} onClick={() => nav("home")} />
                <NavBtn icon={AudioLines} label="Registra" active={tab === "rec" && !top} onClick={() => nav("rec")} />
                <div className="flex justify-center">
                  <button aria-label="Beat Room" onClick={() => { if (top?.k !== "room") store.push({ k: "room" }); }}
                    className={`press -mt-8 grid h-[68px] w-[68px] place-items-center rounded-full bg-foreground shadow-[0_8px_30px_-6px_var(--primary)] ${top?.k === "room" ? "ring-2 ring-primary ring-offset-4 ring-offset-background" : ""}`}>
                    <Logo className={`h-[62px] w-[62px] ${top?.k === "room" ? "animate-slow-spin" : ""}`} />
                  </button>
                </div>
                <NavBtn icon={Search} label="Cerca" active={tab === "search" && !top} onClick={() => nav("search")} />
                <NavBtn icon={User} label="Profilo" active={tab === "profile" && !top} onClick={() => nav("profile")} />
              </div>
            </nav>
          )}
        </div>

        {splash !== "done" && (
          <div className="pointer-events-none absolute inset-0 z-[60] grid place-items-center">
            <div ref={bgRef} className="absolute inset-0 bg-background" />
            <div ref={logoRef} className="relative h-40 w-40 opacity-0 will-change-transform"><Logo className="h-full w-full" /></div>
          </div>
        )}

        {toastMsg && (
          <div className="absolute inset-x-0 z-[70] flex justify-center" style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }}>
            <div className="animate-toast-in flex items-center gap-2 rounded-full border border-border bg-surface-2 px-4 py-2 text-sm font-medium shadow-xl"><span className="h-2 w-2 rounded-full bg-primary" />{toastMsg}</div>
          </div>
        )}

        {share && (
          <Sheet onClose={() => setShare(false)} title="Invita su Beat Room">
            <div className="flex items-center gap-2 rounded-2xl bg-surface-2 px-4 py-3 text-sm"><Link2 className="h-4 w-4 text-purple-light" /><span className="truncate">beatroom.app/u/{me?.username}</span></div>
            <div className="mt-4 grid grid-cols-3 gap-3">
              {[{ l: "WhatsApp", I: MessageCircle }, { l: "Messaggi", I: Smartphone }, { l: "Instagram", I: Instagram }, { l: "Telegram", I: Send }, { l: "Mail", I: Mail }, { l: "Copia link", I: Copy }].map(({ l, I }) => (
                <button key={l} onClick={() => { if (l === "Copia link") navigator.clipboard?.writeText(`https://beatroom.app/u/${me?.username}`).catch(() => {}); setShare(false); toast(l === "Copia link" ? "Link copiato" : `Condiviso su ${l}`); }}
                  className="press flex flex-col items-center gap-2 rounded-2xl bg-surface-2 py-4 text-xs font-semibold"><I className="h-6 w-6" />{l}</button>
              ))}
            </div>
          </Sheet>
        )}
      </div>
    </StoreCtx.Provider>
  );
}

function SideBtn({ icon: I, label, active, onClick }: { icon: typeof Home; label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`press flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition hover:bg-surface-2 ${active ? "bg-surface-2 text-foreground" : "text-muted-foreground"}`}>
      <I className="h-5 w-5" strokeWidth={active ? 2.4 : 1.8} />{label}{active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
    </button>
  );
}

function NavBtn({ icon: I, label, active, onClick }: { icon: typeof Home; label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label={label} className="press flex flex-col items-center gap-1 py-1">
      <I className={`h-6 w-6 ${active ? "text-foreground" : "text-muted-foreground"}`} strokeWidth={active ? 2.4 : 1.8} />
      <span className={`h-1 w-1 rounded-full ${active ? "bg-primary" : "bg-transparent"}`} />
    </button>
  );
}
