import { notifTarget, ago } from "./notifications";
import { FreestylePosts } from "./screens-social";
import { useEffect, useRef, useState } from "react";
import { badgeLabel, totalUnread, useDmUnread } from "./dm-unread";
import { Bell, Eye, Heart, Send, Users, Clock } from "lucide-react";
import { BEATS, PLAYLISTS, GENRES, genresOf, LIVES, LIVE_COMMENTS, beatById, fmt } from "./data";
import { useStore } from "./store";
import { StoryTray } from "./story-viewer";
import { loadLives, loadMyPrivateLives, type LiveRow } from "./live";
import { homeCameraSwipe } from "@/lib/story-composition";
import { Logo, Cover, Avatar, Wave, SectionTitle, Screen, BeatRow, Sheet, Chip, beatIdx, ProgressRing } from "./ui";

const now = () => new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

export function HomeScreen() {
  const s = useStore();
  const unread = s.unread;
  const dmUnread = totalUnread(useDmUnread(s.uid).data);
  const liveCount = LIVES.reduce((a, l) => a + l.participants.length, 0) * 13;
  const savedB = BEATS.filter((b) => s.saved.has(b.id));
  const online = s.buddies.filter((b) => b.online);
  const swipe = useRef<{ x: number; y: number; time: number } | null>(null);
  return (
    <div className="animate-fade-up" onTouchStart={e => {
      const target = e.target as HTMLElement;
      if (target.closest("button,a,input,textarea,video,audio,[role=button],[aria-label=Stories]")) { swipe.current = null; return; }
      let node: HTMLElement | null = target;
      while (node && node !== e.currentTarget) { if (node.scrollWidth > node.clientWidth && /auto|scroll/.test(getComputedStyle(node).overflowX)) { swipe.current = null; return; } node = node.parentElement; }
      const t = e.touches[0]; swipe.current = t && e.touches.length === 1 ? { x: t.clientX, y: t.clientY, time: performance.now() } : null;
    }} onTouchEnd={e => {
      const start = swipe.current, t = e.changedTouches[0]; swipe.current = null;
      if (start && t && homeCameraSwipe(t.clientX - start.x, t.clientY - start.y, performance.now() - start.time)) s.push({ k: "story-create" });
    }} onTouchCancel={() => { swipe.current = null; }}>
      <header className="flex items-center justify-between px-5 pb-5 pt-2 md:px-8 lg:pt-6">
        <div className="flex items-center gap-2 lg:hidden"><Logo splashTarget className="h-9 w-9" /><span className="font-display text-xl font-bold tracking-tight">Beat Room</span></div>
        <h1 className="hidden font-display text-3xl font-bold tracking-tight lg:block">Home</h1>
        <div className="flex items-center gap-2">
          <button aria-label="Notifications" onClick={() => s.push({ k: "notifs" })} className="press relative grid h-11 w-11 place-items-center rounded-full bg-surface">
            <Bell className="h-5 w-5" />{unread > 0 && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary" />}
          </button>
          <button aria-label={dmUnread > 0 ? `Messages, ${badgeLabel(dmUnread)} unread` : "Messages"} onClick={() => s.push({ k: "messages" })} className="press relative grid h-11 w-11 place-items-center rounded-full bg-surface"><Send className="h-5 w-5" />{dmUnread > 0 && <span aria-hidden className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground ring-2 ring-background">{badgeLabel(dmUnread)}</span>}</button>
        </div>
      </header>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] lg:gap-8 lg:px-8">
        <div className="min-w-0">
          <StoryTray />
          <button onClick={() => s.push({ k: "lives" })} className="press mx-5 mb-7 block w-[calc(100%-2.5rem)] overflow-hidden rounded-3xl border border-border p-5 text-left md:mx-8 md:w-[calc(100%-4rem)] lg:mx-0 lg:w-full lg:p-8"
            style={{ background: "linear-gradient(135deg, oklch(0.32 0.13 26) 0%, oklch(0.25 0.14 295) 100%)" }}>
            <div className="lg:flex lg:items-end lg:justify-between lg:gap-8">
              <div>
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-foreground"><span className="h-2 w-2 animate-pulse rounded-full bg-primary" />Live now</p>
                <p className="mt-2 font-display text-2xl font-bold leading-tight lg:text-4xl">{liveCount} freestylers<br />in Beat Room</p>
                <p className="mt-1 text-sm text-foreground/80">{LIVES.length} active Beat Rooms</p>
              </div>
              <div className="mt-4 flex items-center justify-between gap-4 lg:mt-0 lg:flex-col lg:items-end">
                <div className="flex -space-x-2">{LIVES.flatMap((l) => l.participants).slice(0, 5).map((n) => <Avatar key={n} name={n} size={30} />)}</div>
                <span className="rounded-full bg-foreground px-3 py-1.5 text-xs font-bold text-background lg:px-5 lg:py-2.5 lg:text-sm">Watch lives</span>
              </div>
            </div>
          </button>

          <SectionTitle action="View all" onAction={() => s.goTab("profile", 1)}>Saved beats</SectionTitle>
          <div className="no-scrollbar mb-7 flex gap-3 overflow-x-auto px-5 md:px-8 lg:px-0">
            {savedB.length === 0 && <p className="text-sm text-muted-foreground">Save a beat with the bookmark icon.</p>}
            {savedB.map((b) => (
              <button key={b.id} onClick={() => s.play(b)} className="press w-36 shrink-0 text-left">
                <Cover index={beatIdx(b)} title={b.title} size={144} rounded="rounded-2xl" big />
                <p className="mt-2 truncate text-sm font-semibold">{b.title}</p>
                <p className="truncate text-xs text-muted-foreground">Prod. {b.producer.replace("@", "")} · {b.bpm} BPM · {b.genre}</p>
              </button>
            ))}
          </div>

          <SectionTitle>For you</SectionTitle>
          <div className="mb-7 grid gap-2 px-4 md:grid-cols-2 md:px-8 lg:px-0">{BEATS.slice(0, 10).map((b) => <BeatRow key={b.id} b={b} pill />)}</div>

          <SectionTitle>Freestyles</SectionTitle>
          <div className="mb-7 px-4 md:px-8 lg:px-0"><FreestylePosts /></div>

          <SectionTitle>Genres</SectionTitle>
          <div className="grid grid-cols-2 gap-3 px-5 md:grid-cols-3 md:px-8 lg:px-0">
            {GENRES.map((g, i) => (
              <button key={g} onClick={() => s.push({ k: "genre", g })} className="press relative h-20 overflow-hidden rounded-2xl border border-border bg-surface p-3 text-left">
                <span className="font-display text-lg font-bold">{g}</span>
                <span className="absolute bottom-2 left-3 text-[11px] text-muted-foreground">{BEATS.filter((b) => genresOf(b.genre).includes(g)).length} beats</span>
                <span className={`absolute -bottom-6 -right-6 h-16 w-16 rounded-full border-[6px] ${i % 3 === 2 ? "border-purple" : i % 2 ? "border-primary" : "border-surface-2"}`} />
              </button>
            ))}
          </div>
        </div>

        <aside className="hidden space-y-5 lg:block">
          <div className="rounded-3xl border border-border bg-surface p-4">
            <div className="mb-2 flex items-center justify-between"><h2 className="font-display text-lg font-bold">Buddies online</h2><span className="text-xs text-muted-foreground">{online.length}</span></div>
            {online.slice(0, 6).map((b) => (
              <button key={b.name} onClick={() => s.push({ k: "user", name: b.name })} className="flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left hover:bg-surface-2">
                <div className="relative"><Avatar name={b.name} size={36} /><span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-primary" /></div>
                <span className="flex-1 truncate text-sm font-semibold">{b.name}</span>
              </button>
            ))}
            <button onClick={() => s.push({ k: "buddies" })} className="press mt-2 w-full rounded-full bg-primary py-2.5 text-sm font-semibold">Invite to Beat Room</button>
          </div>
          <div className="rounded-3xl border border-border bg-surface p-4">
            <div className="mb-2 flex items-center justify-between"><h2 className="font-display text-lg font-bold">Recent notifications</h2><button onClick={() => s.push({ k: "notifs" })} className="text-xs font-semibold text-muted-foreground hover:text-foreground">All</button></div>
            {s.notifs.length === 0 && <p className="py-2 text-sm text-muted-foreground">No notifications yet.</p>}
            {s.notifs.slice(0, 4).map((n) => (
              <button key={n.id} onClick={() => { const to = notifTarget(n); if (to) s.push(to); }} className="flex w-full items-start gap-3 py-2 text-left text-sm">
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-foreground"><Logo className="h-7 w-7" /></div>
                <p className="min-w-0 flex-1"><span className="font-semibold">{n.title}</span> <span className="text-muted-foreground">{n.body}</span><span className="block text-[11px] text-muted-foreground">{ago(n.created_at)}</span></p>
              </button>
            ))}
          </div>
          <div className="rounded-3xl border border-border bg-surface p-4">
            <h2 className="mb-2 font-display text-lg font-bold">Activity</h2>
            {s.mySessions.slice(0, 3).map((x) => (
              <button key={x.id} onClick={() => s.push({ k: "session", s: x })} className="flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left hover:bg-surface-2">
                <Cover index={beatIdx(beatById(x.beat)) + 3} title="" size={36} rounded="rounded-lg" />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{x.title}</p><p className="text-[11px] text-muted-foreground">{fmt(x.secs)} · {x.date}</p></div>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

export function GenreScreen({ g }: { g: string }) {
  const s = useStore();
  return (
    <Screen onBack={s.pop} title={g} sub="Beats curated for your flow.">
      <div className="grid grid-cols-1 gap-2 px-4 pb-40 pt-4 md:grid-cols-2">{BEATS.filter((b) => genresOf(b.genre).includes(g)).map((b) => <BeatRow key={b.id} b={b} pill />)}</div>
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
        <p className="text-sm text-muted-foreground">{pl.beats.length} beats · Saved playlist</p>
      </div>
      <div className="grid grid-cols-1 gap-2 px-4 pb-40 pt-5 md:grid-cols-2">{pl.beats.map((id) => <BeatRow key={id} b={beatById(id)} pill />)}</div>
    </Screen>
  );
}

export function NotificationsScreen() {
  const s = useStore();
  const [seen] = useState(() => new Set(s.notifs.filter((n) => !n.read).map((n) => n.id)));
  useEffect(() => { if (s.unread) s.markNotifsRead(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const actor = (id: string | null) => s.profiles.find((p) => p.id === id);
  return (
    <Screen onBack={s.pop} title="Notifications">
      <div className="px-3 pb-10 pt-3">
        {s.notifs.length === 0 && <div className="flex flex-col items-center gap-2 py-16 text-center text-sm text-muted-foreground"><Bell className="h-7 w-7" />No notifications yet.<br />Follows, new beats and ratings will show up here.</div>}
        {s.notifs.map((n) => {
          const a = actor(n.actor_id);
          const to = notifTarget(n);
          return (
            <button key={n.id} onClick={() => { if (to) s.push(to); }}
              className={`press flex w-full items-center gap-3 rounded-2xl p-3 text-left ${seen.has(n.id) ? "bg-surface" : ""}`}>
              {a ? <Avatar name={a.display_name} photo={a.avatar_url} /> : <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-foreground"><Logo className="h-10 w-10" /></div>}
              <p className="min-w-0 flex-1 text-sm"><span className="font-semibold">{n.title}</span><span className="block break-words text-muted-foreground">{n.body}</span><span className="block text-xs text-muted-foreground">{ago(n.created_at)}</span></p>
              {seen.has(n.id) && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />}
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
  const [real, setReal] = useState<LiveRow[] | null>(null);
  const [mine, setMine] = useState<(LiveRow & { host_username: string })[]>([]);
  useEffect(() => { let on = true; const f = () => { void loadLives().then((r) => { if (on) setReal(r); }); if (s.uid) void loadMyPrivateLives(s.uid).then((r) => { if (on) setMine(r); }); }; f(); const i = setInterval(f, 10000); return () => { on = false; clearInterval(i); }; }, [s.uid]);
  const rejoin = (l: LiveRow & { host_username: string }) => {
    if (s.mode === "producer") { s.toast("Switch to Freestyler mode to start a session"); return; }
    s.push({ k: "preflight", cfg: { mode: "buddy", beat: beatById(l.beat_key), bars: 8, turnOn: false, invited: [], participants: [s.me.name, l.host_username], room: l.room_id, host: false } });
  };
  return (
    <Screen onBack={s.pop} title="Live now" sub="Public freestyles happening now">
      {mine.length > 0 && (<>
        <p className="px-5 pt-4 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Private · you're invited</p>
        <div className="grid grid-cols-1 gap-3 px-4 pt-3 md:grid-cols-2 xl:grid-cols-3">
          {mine.map((l) => { const b = beatById(l.beat_key); return (
            <div key={l.room_id} className="overflow-hidden rounded-3xl border border-purple/50 bg-surface">
              <div className="relative flex h-24 items-center justify-center gap-3" style={{ background: "linear-gradient(135deg, oklch(0.22 0.12 295), oklch(0.28 0.11 26))" }}>
                {l.participants.map((p, i) => <Avatar key={p} name={p} size={44} active={i === 0} />)}
                <span className="absolute left-3 top-3"><Chip purple>Private</Chip></span>
              </div>
              <div className="flex items-center gap-2 p-3">
                <div className="min-w-0 flex-1"><p className="truncate font-display font-bold">@{l.host_username}'s room</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{b.title} · {b.bpm} BPM</p></div>
                <button onClick={() => rejoin(l)} className="press rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground">Join</button>
              </div>
            </div>
          ); })}
        </div>
      </>)}
      <div className="grid grid-cols-1 gap-3 px-4 pt-4 md:grid-cols-2 xl:grid-cols-3">
        {real?.map((l) => { const b = beatById(l.beat_key); return (
          <button key={l.room_id} onClick={() => s.push({ k: "watch", room: l.room_id })} className="press overflow-hidden rounded-3xl border border-primary/50 bg-surface text-left">
            <div className="relative flex h-32 items-center justify-center gap-3" style={{ background: "linear-gradient(135deg, oklch(0.28 0.11 26), oklch(0.22 0.12 295))" }}>
              {l.participants.map((p, i) => <Avatar key={p} name={p} size={52} active={i === 0} />)}
              <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary-foreground" />LIVE</span>
              <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-background/60 px-2 py-0.5 text-[11px] font-semibold"><Eye className="h-3 w-3" />{l.viewer_count}</span>
            </div>
            <div className="p-3"><p className="truncate font-display font-bold">{l.title}</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{b.title} · {b.bpm} BPM</p></div>
          </button>
        ); })}
        {real && real.length === 0 && <p className="col-span-full rounded-2xl bg-surface p-4 text-center text-sm text-muted-foreground">No public freestyles live right now.</p>}
      </div>
      <p className="px-5 pt-6 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Demo room · separate from real sessions</p>
      <div className="grid grid-cols-1 gap-3 px-4 pb-40 pt-4 md:grid-cols-2 xl:grid-cols-3">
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
                <span className="absolute bottom-2 left-3 text-[11px] font-semibold">{l.participants[0]}'s turn</span>
              </button>
              <div className="p-3">
                <p className="flex items-center gap-2 font-display font-bold">{l.title}<Chip>Demo</Chip></p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{l.participants.join(", ")}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <Chip purple>{b.title}</Chip><Chip>{b.bpm} BPM</Chip>
                  <span className="flex items-center gap-1 text-muted-foreground"><Clock className="h-3 w-3" />{l.waiting.length} waiting</span>
                </div>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => s.push({ k: "live", id: l.id })} className="press flex-1 rounded-full bg-foreground py-2.5 text-sm font-semibold text-background">Watch</button>
                  {l.open && s.mode !== "producer" && (
                    <button onClick={() => { setQueued((q) => new Set(q).add(l.id)); s.toast(`In queue: position ${l.waiting.length + 1}`); }} disabled={queued.has(l.id)}
                      className={`press flex-1 rounded-full py-2.5 text-sm font-semibold ${queued.has(l.id) ? "bg-purple/20 text-purple-light" : "bg-primary text-primary-foreground"}`}>
                      {queued.has(l.id) ? "Waiting" : l.participants.length < 4 ? "Join" : "Get in line"}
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
  const [comments, setComments] = useState<{ u: string; t: string; me?: boolean; at: string }[]>(LIVE_COMMENTS.slice(0, 3).map(([u, t]) => ({ u, t, at: now() })));
  const [txt, setTxt] = useState("");
  const [hearts, setHearts] = useState<number[]>([]);
  const [waitSheet, setWaitSheet] = useState(false);
  const [queued, setQueued] = useState(false);
  const ci = useRef(3);
  const listRef = useRef<HTMLDivElement>(null);
  const listRef2 = useRef<HTMLDivElement>(null);
  const turnLen = Math.round((16 * 240) / b.bpm);
  const active = Math.floor(secs / turnLen) % l.participants.length;
  const prog = (secs % turnLen) / turnLen;
  useEffect(() => {
    const t = setInterval(() => setSecs((x) => x + 1), 1000);
    const c = setInterval(() => { const [u, tt] = LIVE_COMMENTS[ci.current % LIVE_COMMENTS.length]!; ci.current++; setComments((x) => [...x.slice(-30), { u, t: tt, at: now() }]); }, 2600);
    return () => { clearInterval(t); clearInterval(c); };
  }, []);
  useEffect(() => { listRef.current?.scrollTo({ top: 99999, behavior: "smooth" }); listRef2.current?.scrollTo({ top: 99999, behavior: "smooth" }); }, [comments]);
  const react = () => { const k = Date.now(); setHearts((h) => [...h, k]); setTimeout(() => setHearts((h) => h.filter((x) => x !== k)), 1400); };
  const send = () => { if (!txt.trim()) return; setComments((x) => [...x, { u: s.me.name, t: txt.trim(), me: true, at: now() }]); setTxt(""); };
  const waiting = queued ? [...l.waiting, s.me.name] : l.waiting;

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-background safe-top animate-fade-up lg:flex-row lg:pt-0">
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col lg:px-6 lg:py-5">
      <div className="flex items-center justify-between px-4 py-2">
        <button onClick={s.pop} className="press rounded-full bg-surface px-3 py-2 text-sm font-semibold">Close</button>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="flex items-center gap-1 rounded-full bg-primary px-2 py-1"><span className="h-1.5 w-1.5 rounded-full bg-primary-foreground" />LIVE {fmt(secs)}</span>
          <span className="flex items-center gap-1 rounded-full bg-surface px-2 py-1"><Eye className="h-3 w-3" />{l.viewers + Math.floor(secs / 20)}</span>
        </div>
      </div>
      <p className="px-4 font-display text-xl font-bold">{l.title}</p>
      <div className="mx-auto mt-2 rounded-full bg-purple px-3 py-1 text-xs font-bold">{l.participants[active]}'s turn</div>
      <div className="grid flex-1 grid-cols-2 place-content-center gap-4 px-4 py-4 lg:mx-auto lg:w-full lg:max-w-3xl lg:gap-8">
        {l.participants.map((p, i) => (
          <button key={p} onClick={() => s.toast("Demo participant · not a real account")} className="flex flex-col items-center gap-2">
            {i === active ? <ProgressRing size={96} progress={prog} color="var(--purple)"><Avatar name={p} size={80} /></ProgressRing> : <div className="grid h-24 w-24 place-items-center opacity-70"><Avatar name={p} size={80} /></div>}
            <span className="flex h-4 items-center gap-1 text-sm font-semibold">{p}{i === active && <Wave playing bars={4} tall={12} color="bg-purple-light" />}</span>
          </button>
        ))}
      </div>
      <div className="mx-4 flex items-center gap-2 rounded-2xl bg-surface p-2 lg:mx-auto lg:w-full lg:max-w-3xl">
        <Cover index={beatIdx(b)} title={b.title} size={34} rounded="rounded-lg" />
        <div className="flex-1"><p className="text-sm font-bold">{b.title}</p><p className="text-[11px] text-muted-foreground">{b.producer} · {b.bpm} BPM</p></div>
        <button onClick={() => setWaitSheet(true)} className="press flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold"><Users className="h-3.5 w-3.5" />{waiting.length} waiting</button>
      </div>
      <div ref={listRef} className="no-scrollbar relative mx-4 mt-2 h-36 lg:hidden space-y-1.5 overflow-y-auto" style={{ maskImage: "linear-gradient(transparent, black 30%)" }}>
        {comments.map((c, i) => <p key={i} className="animate-fade-up text-sm"><span className={`font-semibold ${c.me ? "text-primary" : "text-purple-light"}`}>{c.u}</span> {c.t}</p>)}
      </div>
      <div className="pointer-events-none absolute bottom-28 right-6">{hearts.map((h) => <Heart key={h} className="absolute h-6 w-6 text-primary" fill="currentColor" style={{ animation: "br-float 1.4s ease-out forwards" }} />)}</div>
      <div className="flex items-center gap-2 px-4 pt-2 safe-bottom lg:hidden">
        <input value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Write a comment…" className="min-w-0 flex-1 rounded-full bg-surface px-4 py-3 text-sm outline-none placeholder:text-muted-foreground" />
        <button onClick={send} aria-label="Send" className="press grid h-11 w-11 place-items-center rounded-full bg-surface"><Send className="h-5 w-5" /></button>
        <button onClick={react} aria-label="Reaction" className="press grid h-11 w-11 place-items-center rounded-full bg-primary"><Heart className="h-5 w-5" fill="currentColor" /></button>
      </div>
      </div>
      <aside className="hidden w-[360px] shrink-0 flex-col border-l border-border bg-surface/40 lg:flex">
        <div className="border-b border-border p-4">
          <p className="font-display text-lg font-bold">{l.title}</p>
          <div className="mt-2 flex flex-wrap gap-2 text-xs"><Chip purple>{b.title}</Chip><Chip>{b.bpm} BPM</Chip><Chip>{l.viewers + Math.floor(secs / 20)} viewers</Chip></div>
          <div className="mt-3 flex items-center justify-between"><span className="text-sm font-semibold">Waitlist · {waiting.length}</span>
            {l.open && !queued && s.mode !== "producer" && <button onClick={() => { setQueued(true); s.toast(`You are in queue: position ${l.waiting.length + 1}`); }} className="press rounded-full bg-primary px-3 py-1.5 text-xs font-semibold">Get in line</button>}</div>
          <div className="mt-2 flex flex-wrap gap-1.5">{waiting.map((w, i) => <span key={w} className={`rounded-full bg-surface-2 px-2 py-0.5 text-[11px] ${w === s.me.name ? "text-primary" : "text-muted-foreground"}`}>{i + 1}. {w === s.me.name ? "You" : w}</span>)}</div>
        </div>
        <p className="px-4 pt-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Live chat</p>
        <div ref={listRef2} className="no-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {comments.map((c, i) => (
            <div key={i} className="flex gap-2 animate-fade-up">
              <Avatar name={c.u} size={28} />
              <p className="min-w-0 flex-1 text-sm"><span className={`font-semibold ${c.me ? "text-primary" : "text-purple-light"}`}>{c.u}</span> <span className="text-[10px] text-muted-foreground">{c.at}</span><span className="block break-words">{c.t}</span></p>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-2 border-t border-border p-3">
          <input value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Write a comment…" className="min-w-0 flex-1 rounded-full bg-surface px-4 py-2.5 text-sm outline-none placeholder:text-muted-foreground" />
          <button onClick={send} aria-label="Send" className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><Send className="h-4 w-4" /></button>
          <button onClick={react} aria-label="Reaction" className="press grid h-10 w-10 place-items-center rounded-full bg-primary"><Heart className="h-4 w-4" fill="currentColor" /></button>
        </div>
      </aside>
      {waitSheet && (
        <Sheet onClose={() => setWaitSheet(false)} title="People waiting">
          {waiting.length === 0 && <p className="py-4 text-sm text-muted-foreground">No one in queue.</p>}
          {waiting.map((w, i) => (
            <div key={w} className="flex items-center gap-3 py-2">
              <span className="w-6 font-display font-bold text-muted-foreground">{i + 1}</span><Avatar name={w} size={40} />
              <span className={`flex-1 font-semibold ${w === s.me.name ? "text-primary" : ""}`}>{w === s.me.name ? "You" : w}</span>
            </div>
          ))}
          {l.open && !queued && s.mode !== "producer" && <button onClick={() => { setQueued(true); s.toast(`You are in queue: position ${l.waiting.length + 1}`); }} className="press mt-3 w-full rounded-full bg-primary py-3.5 font-semibold">Get in line</button>}
        </Sheet>
      )}
    </div>
  );
}
