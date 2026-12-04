import { supabase } from "@/integrations/supabase/client";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Users, Shuffle, Mic, X, Search, SwitchCamera, Music2, LogOut, ShieldCheck, Check, UserPlus, Play, Pause, Volume2, Globe, Lock, Eye, SkipForward, Hand, ListMusic, Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { roomBeats, BEATS, GENRES, fmt, turnSecs, durSecs, beatById, isDbBeat, type Beat } from "./data";
import { useCamera, useMic, CAM_MSG, camHelp } from "./camera";
import { useFreestyleTime, useLiveBroadcast, useLiveRow, useRoomVisibility } from "./live";
import { startRecording, type Rec, type Tile } from "./recorder";
import { useStore, type SessionCfg, type Summary } from "./store";
import { useRoom, type BeatState } from "./realtime";
import { useLiveChat, ChatOverlay } from "./livechat";
import { Logo, Avatar, Wave, Screen, Sheet, Modal, Toggle, CheckBox, Cover, beatIdx, ProgressRing, Silhouette, useIsDesktop, Stars } from "./ui";

import monochrome from "@/assets/beatroom-monochrome.asset.json";
import { CALL_REVEAL_MS, callLibrary, createCallActionLock, exploreSections, moveItem, pickNext } from "./call-ui";
import { ReorderList, SwipeRow } from "./call-queue";
import { CallBeatTitle } from "./call-beat-title";
import { randomPartner, randomRoom, searchFailed } from "./random-match";
import { SessionRecordings, playbackDelta } from "./session-recordings";
import { SessionEnd } from "./session-end";
import { CallDeviceIcon } from "./call-device-icon";
import { WordPrompt, useTickedValue } from "./word-prompt-view";
import { addWordCue, callWord, wordGroupAt, type WordCue } from "./word-prompt";

const LS = { perm: "br_perm_ok" };
/** Participant photo by identity: index 0 is always me; everyone else resolves their own real profile. */
const photoOf = (s: ReturnType<typeof useStore>, name: string, i: number) => (i === 0 ? s.me.photo : s.real(name.replace(/^@/, ""))?.profile.avatar_url ?? null);
const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

export function RoomChooser() {
  const s = useStore();
  const go = (mode: "buddy" | "random" | "solo") => {
    if (mode === "buddy") s.push({ k: "buddies" });
    else if (mode === "solo") s.goTab("rec");
    else if (mode === "random") s.push({ k: "preflight", cfg: { mode: "random", beat: roomBeats()[0]!, bars: 16, turnOn: true, invited: [], participants: [s.me.name] } });
  };
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-background px-5 pb-32 safe-top animate-fade-up md:px-[max(2rem,calc((100%-56rem)/2))] lg:pb-16">
      <button onClick={s.pop} aria-label="Close" className="press mt-2 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface"><X className="h-5 w-5" /></button>
      <h1 className="mt-5 font-display text-3xl font-bold leading-tight tracking-tight">Choose how to start your Beat Room</h1>
      <div className="mt-6 grid min-h-0 flex-1 grid-rows-3 gap-3 md:max-h-[440px] md:grid-cols-3 md:grid-rows-1 md:gap-4">
        {([
          { id: "buddy", I: Users, t: "Buddy", d: "Freestyle with your friends.", red: false },
          { id: "random", I: Shuffle, t: "Random", d: "Find a freestyler right away.", red: true },
          { id: "solo", I: Mic, t: "Solo", d: "Record a freestyle on your own.", red: false },
        ] as const).map(({ id, I, t, d, red }) => {
          return (
            <button key={id} onClick={() => go(id)} className={`press relative flex min-h-0 flex-col justify-center overflow-hidden rounded-3xl border p-5 pr-24 text-left md:justify-end md:pr-5 ${red ? "border-primary/60" : "border-border"}`}
              style={{ background: red ? "radial-gradient(circle at 100% 0%, color-mix(in oklab, var(--primary) 70%, transparent), var(--surface) 65%)" : "radial-gradient(circle at 100% 0%, color-mix(in oklab, var(--purple) 35%, transparent), var(--surface) 60%)" }}>
              <div className={`absolute right-5 top-1/2 grid h-14 w-14 -translate-y-1/2 place-items-center rounded-full md:top-5 md:translate-y-0 ${red ? "bg-primary" : "bg-foreground text-background"}`}><I className="h-6 w-6" /></div>
              <p className="font-display text-2xl font-bold md:text-3xl">{t}</p>
              <p className="text-muted-foreground">{d}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function BuddiesScreen() {
  const s = useStore();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [sheet, setSheet] = useState(false);
  const [beat, setBeat] = useState<Beat>(() => BEATS.find((b) => s.saved.has(b.id)) ?? roomBeats()[0]!);
  const [pickBeat, setPickBeat] = useState(false);
  const desk = useIsDesktop();
  const [bars, setBars] = useState<4 | 8 | 16>(16);
  const [turnOn, setTurnOn] = useState(true);
  const [vis, setVis] = useState<"public" | "private">("private");
  const online = s.buddies.filter((b) => b.online);
  const list = [...online, ...s.buddies.filter((b) => !b.online)].filter((b) => b.name.toLowerCase().includes(q.toLowerCase()));
  const toggle = (n: string) => setSel((x) => { const y = new Set(x); if (y.has(n)) y.delete(n); else y.add(n); return y; });
  const allOn = s.buddies.length > 0 && s.buddies.every((b) => sel.has(b.name));
  const start = () => {
    const invited = [...sel];
    s.push({ k: "preflight", cfg: { mode: "buddy", beat, bars, turnOn, invited, participants: [s.me.name], vis } });
  };
  return (
    <Screen title="My Buddies" onBack={s.pop} sub={`${online.length} online now · Buddy = you follow each other`}>
      <div className="mx-5 mt-3 flex items-center gap-2 rounded-2xl bg-surface px-4 py-3">
        <Search className="h-5 w-5 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Buddy" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
      </div>
      <div className="px-5 pb-40 pt-2 md:grid md:grid-cols-2 md:gap-x-8">
        {list.map((b) => (
          <button key={b.name} onClick={() => toggle(b.name)} className="flex w-full min-w-0 items-center gap-3 py-2.5 text-left">
            <div className="relative"><Avatar name={b.name} />{b.online && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-background bg-primary" />}</div>
            <div className="min-w-0 flex-1"><p className="truncate font-semibold">{b.name}</p><p className={`text-xs ${b.online ? "text-purple-light" : "text-muted-foreground"}`}>{b.online ? "Online" : "Offline"}</p></div>
            <CheckBox on={sel.has(b.name)} />
          </button>
        ))}
        {list.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">No Buddy found</p>}
      </div>
      <div className="absolute inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 pt-3 backdrop-blur safe-bottom">
        <p className="pb-2 text-center text-xs text-muted-foreground">{sel.size ? `${sel.size} ${sel.size === 1 ? "person selected" : "people selected"}` : "Select one or more Buddies (even offline)"}</p>
        <div className="mx-auto flex max-w-xl gap-3">
          <button onClick={() => setSel(allOn ? new Set() : new Set(s.buddies.map((b) => b.name)))} className="press flex-1 rounded-full bg-surface py-3.5 font-semibold">{allOn ? "Deselect" : "Select all"}</button>
          <button disabled={!sel.size} onClick={() => setSheet(true)} className={`press flex-1 rounded-full py-3.5 font-semibold transition ${sel.size ? "bg-primary text-primary-foreground" : "bg-surface-2 text-muted-foreground"}`}>Invite{sel.size ? ` (${sel.size})` : ""}</button>
        </div>
      </div>
      {sheet && (
        <Sheet onClose={() => setSheet(false)} title="Prepare the Beat Room">
          <div className="flex items-center gap-3"><div className="flex -space-x-2">{[...sel].slice(0, 6).map((n) => <Avatar key={n} name={n} size={28} />)}</div><span className="text-xs text-muted-foreground">{sel.size} {sel.size === 1 ? "invite" : "invites"}</span></div>
          <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Beat</p>
          <button onClick={() => setPickBeat(true)} className="press flex w-full items-center gap-3 rounded-2xl border border-purple bg-purple/10 p-2 text-left">
            <Cover index={beatIdx(beat)} title={beat.title} src={beat.cover ?? null} size={44} rounded="rounded-lg" />
            <div className="min-w-0 flex-1"><p className="truncate font-display text-sm font-bold">{beat.title}</p><p className="truncate text-xs text-muted-foreground">{beat.producer} · {beat.bpm} BPM · {beat.genre}</p></div>
            <span className="shrink-0 rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold">Change</span>
          </button>
          <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Turn duration</p>
          <div className="grid grid-cols-3 gap-2">
            {([4, 8, 16] as const).map((n) => (
              <button key={n} onClick={() => setBars(n)} className={`press rounded-xl border py-2.5 text-center ${bars === n ? "border-purple bg-purple/15" : "border-border"}`}>
                <p className="font-display font-bold">{n} bars</p><p className="text-[11px] text-muted-foreground">≈ {turnSecs(n, beat.bpm)} s</p>
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-surface-2 p-4">
            <div className="flex-1"><p className="font-semibold">Show turn indicator</p><p className="text-xs text-muted-foreground">Automatically alternates turns during the freestyle.</p></div>
            <Toggle on={turnOn} onChange={setTurnOn} />
          </div>
          <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Session</p>
          <div className="grid grid-cols-2 gap-2">
            {([["private", "Private", "Only invited Buddies", Lock], ["public", "Public", "Shown in Watch Lives", Globe]] as const).map(([k, l, d, I]) => (
              <button key={k} onClick={() => setVis(k)} className={`press rounded-2xl border p-3 text-left ${vis === k ? "border-purple bg-purple/15" : "border-border"}`}>
                <I className="h-5 w-5" /><p className="mt-1 font-semibold">{l}</p><p className="text-[11px] text-muted-foreground">{d}</p>
              </button>
            ))}
          </div>
          <button onClick={start} className="press glow-red mt-5 w-full rounded-full bg-primary py-4 font-display text-lg font-bold text-primary-foreground">Start</button>
        </Sheet>
      )}
      {pickBeat && <BeatPicker desk={desk} title="Choose a beat" current={beat.id} onClose={() => setPickBeat(false)} onPick={(b) => { setBeat(b); setPickBeat(false); }} />}
    </Screen>
  );
}

/** Permessi (solo prima volta), poi prosegue */
export function Preflight({ cfg }: { cfg: SessionCfg }) {
  const s = useStore();
  const [step, setStep] = useState<"perm" | "denied" | null>(null);
  const next = () => s.replace(cfg.mode === "random" ? { k: "random", cfg } : cfg.room && !cfg.host ? { k: "call", cfg } : { k: "waiting", cfg });
  const afterPerm = () => next();
  useEffect(() => { if (lsGet(LS.perm)) afterPerm(); else setStep("perm"); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ask = async () => {
    try {
      // Permission test only: this temporary stream is closed on purpose; the room opens its own live camera
      const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user" } });
      st.getTracks().forEach((t) => t.stop());
      lsSet(LS.perm, "1");
      afterPerm();
    } catch { setStep("denied"); }
  };
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-background px-6 safe-top md:px-[max(1.5rem,calc((100%-30rem)/2))]">
      <button onClick={s.pop} aria-label="Close" className="press mt-2 grid h-10 w-10 place-items-center rounded-full bg-surface"><X className="h-5 w-5" /></button>
      {(step === "perm" || step === "denied") && (
        <div className="flex flex-1 flex-col justify-center gap-5 pb-16 animate-fade-up">
          <div className="grid h-16 w-16 place-items-center rounded-2xl bg-purple/20 text-purple-light"><ShieldCheck className="h-8 w-8" /></div>
          <h1 className="font-display text-3xl font-bold leading-tight">Microphone and camera</h1>
          <p className="text-muted-foreground">Beat Room uses the <b className="text-foreground">microphone</b> to let others hear your bars and the <b className="text-foreground">camera</b> for video mode. You can turn them off at any time during the session.</p>
          {step === "denied" && (
            <div className="rounded-2xl border border-primary/50 bg-primary/10 p-4 text-sm">
              <p className="font-semibold">Permission denied</p>
              <p className="mt-1 text-muted-foreground">To re-enable: on iPhone go to Settings › Safari › Camera & Microphone › Allow. In browser, tap the icon next to the address bar and allow access.</p>
            </div>
          )}
          <button onClick={ask} className="press glow-red mt-2 w-full rounded-full bg-primary py-4 font-display text-lg font-bold">{step === "denied" ? "Try again" : "Allow"}</button>
          {step === "denied" && <button onClick={() => { lsSet(LS.perm, "1"); afterPerm(); }} className="press w-full rounded-full bg-surface py-3.5 font-semibold">Continue anyway</button>}
        </div>
      )}
    </div>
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

/**
 * Real Random matchmaking: everyone searching joins one presence channel. Searchers are sorted
 * by join time and paired in order, so every device computes the same pairs. The lower username
 * hosts the room; the host's Public/Private choice and beat are used.
 */
export function RandomScreen({ cfg }: { cfg: SessionCfg }) {
  const s = useStore();
  const me = s.me.username;
  const [vis, setVis] = useState<"private" | "public">("private");
  const [found, setFound] = useState<string | null>(null);
  const [secs, setSecs] = useState(0);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const visRef = useRef(vis); visRef.current = vis;
  const chRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const at = useRef(Date.now());
  const matched = useRef(false);
  const enterTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(enterTimer.current), []);
  useEffect(() => { if (found || failed) return; const i = setInterval(() => setSecs((x) => x + 1), 1000); return () => clearInterval(i); }, [found, failed]);
  useEffect(() => {
    if (!me) return;
    let done = false, cancelled = false;
    at.current = Date.now();
    const c = supabase.channel("br-random", { config: { presence: { key: me } } });
    chRef.current = c;
    c.on("presence", { event: "sync" }, () => {
      if (done || matched.current) return;
      const st = c.presenceState() as Record<string, { at: number; vis: "private" | "public"; beat: string }[]>;
      const pair = randomPartner(Object.entries(st).map(([k, v]) => ({ k, ...v[0]! })), me);
      if (!pair) return;
      const { mine, other: o } = pair;
      done = true;
      matched.current = true;
      const host = me < o.k; const h = host ? mine : o;
      const room = randomRoom(mine, o);
      setFound(o.k); s.toast("Freestyler found");
      enterTimer.current = window.setTimeout(() => {
        void c.untrack().finally(() => supabase.removeChannel(c));
        if (cancelled) return;
        s.replace({ k: "call", cfg: { ...cfg, beat: beatById(h.beat), participants: [s.me.name, o.k], room, host, vis: h.vis } });
      }, 2000);
    }).subscribe((x) => {
      if (cancelled || matched.current) return;
      // A failed connection is shown as such; it is never replaced by a simulated participant.
      if (searchFailed(x)) { setFailed(true); return; }
      if (x !== "SUBSCRIBED") return;
      setFailed(false);
      void c.track({ at: at.current, vis: visRef.current, beat: cfg.beat.id }).then((r) => { if (r !== "ok" && !cancelled && !matched.current) setFailed(true); }, () => { if (!cancelled && !matched.current) setFailed(true); });
    });
    // Cancel/leave removes this searcher; nothing that answers later can open a room.
    return () => { cancelled = true; done = true; clearTimeout(enterTimer.current); void supabase.removeChannel(c); chRef.current = null; };
  }, [me, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickVis = (v: "private" | "public") => { setVis(v); void chRef.current?.track({ at: at.current, vis: v, beat: cfg.beat.id }); };
  const prof = found ? s.real(found)?.profile : null;
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center bg-background px-6 safe-top animate-fade-up md:px-[max(1.5rem,calc((100%-30rem)/2))]">
      <div className="mt-2 flex w-full items-center justify-between">
        <button onClick={s.pop} aria-label="Cancel" className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><X className="h-5 w-5" /></button>
        <span className="font-display font-bold">Beat Room Random</span><span className="w-10" />
      </div>
      {!me ? <p className="flex flex-1 items-center text-center text-muted-foreground">Sign in to find a real freestyler.</p> : !found ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-8">
          <LoaderLogo />
          {failed ? <div role="alert" className="max-w-xs text-center"><p className="text-lg">Couldn't start the search.</p><p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p><Button onClick={() => { setFailed(false); setSecs(0); setAttempt((n) => n + 1); }} className="mt-4 h-12 w-full rounded-full">Try again</Button></div>
            : <><p role="status" className="text-lg">Searching for a freestyler…</p><span className="font-display text-sm tabular-nums text-muted-foreground">{fmt(secs)}</span></>}
          {secs > 30 && <p className="max-w-xs text-center text-xs text-muted-foreground">Nobody else is searching right now. Keep this screen open — you'll be matched as soon as someone joins.</p>}
          <div className="w-full max-w-xs">
            <p className="mb-2 text-center text-xs font-semibold uppercase tracking-widest text-muted-foreground">Session</p>
            <div className="flex rounded-full bg-surface p-1 text-sm font-semibold">
              {([["private", "Private", Lock], ["public", "Public", Globe]] as const).map(([k, l, I]) => <button key={k} onClick={() => pickVis(k)} className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 ${vis === k ? "bg-foreground text-background" : "text-muted-foreground"}`}><I className="h-4 w-4" />{l}</button>)}
            </div>
            <p className="mt-2 text-center text-[11px] text-muted-foreground">Public sessions appear in Watch Lives. If you're matched, the room host's choice is used.</p>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 animate-fade-up">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">Freestyler found</p>
          <div className="animate-pulse-ring rounded-full"><Avatar name={found} photo={prof?.avatar_url ?? null} size={128} active /></div>
          <p className="font-display text-3xl font-bold">{prof?.display_name ?? found}</p>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">@{found}</div>
          <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><Wave playing bars={4} tall={12} />Entering Beat Room…</div>
        </div>
      )}
    </div>
  );
}

export function WaitingScreen({ cfg }: { cfg: SessionCfg }) {
  const s = useStore();
  const realInv = cfg.invited.filter((n) => s.real(n));
  if (realInv.length) return <RealWaiting cfg={cfg} real={realInv} />;
  return <MockWaiting cfg={cfg} />;
}

/** Real Buddies: send invites over the lobby, first one who joins enters the room. */
function RealWaiting({ cfg, real }: { cfg: SessionCfg; real: string[] }) {
  const s = useStore();
  // One room per invite attempt; reused after a refresh/remount so no duplicate invites are created
  const key = `br_wait:${s.me.username}:${[...real].sort().join(",")}`;
  const [room, setRoom] = useState<string>(() => { try { const v = JSON.parse(sessionStorage.getItem(key) || "null"); if (v && Date.now() - v.t < 10 * 60_000) return v.room as string; } catch { /* ignore */ } return crypto.randomUUID(); });
  const roomRef = useRef(room);
  type St = "sending" | "sent" | "in" | "no" | "off" | "expired" | "failed" | "cancelled";
  const [st, setSt] = useState<Record<string, St>>(() => Object.fromEntries(cfg.invited.map((n) => [n, real.includes(n) ? "sending" : "no"])));
  const [chosen, setChosen] = useState<string | null>(null);
  const ids = useRef<Record<string, string>>({});
  const done = useRef(false);
  useEffect(() => {
    try { sessionStorage.setItem(key, JSON.stringify({ room, t: Date.now() })); } catch { /* ignore */ }
    let alive = true;
    // 1) Create (or reuse) the saved invite. The backend returns the already-active invite instead of a duplicate;
    //    push problems never fail the invite.
    const send = async (n: string, tries = 3): Promise<void> => {
      const { data, error } = await supabase.rpc("send_invite" as never, { _to_username: n, _room: roomRef.current, _beat: cfg.beat.id, _bars: cfg.bars, _turn_on: cfg.turnOn } as never);
      if (!alive) return;
      if (error) { if (tries > 1) { await new Promise((r) => setTimeout(r, 1500)); return send(n, tries - 1); } console.error("send_invite failed", error); setSt((x) => ({ ...x, [n]: "failed" })); return; }
      if (!data) { setSt((x) => ({ ...x, [n]: "no" })); s.toast(`@${n} can't receive Beat Room invites.`); return; }
      const id = data as string; ids.current[n] = id;
      const { data: row } = await supabase.from("beatroom_invites" as never).select("room_id").eq("id", id).maybeSingle();
      const rid = (row as { room_id: string } | null)?.room_id;
      if (rid && rid !== roomRef.current) { roomRef.current = rid; setRoom(rid); try { sessionStorage.setItem(key, JSON.stringify({ room: rid, t: Date.now() })); } catch { /* ignore */ } }
      setSt((x) => (x[n] === "sending" ? { ...x, [n]: s.lobby.online.has(n) ? "sent" : "off" } : x));
      // 2) Instant in-app invite for Buddies who have the app open (same room as the saved invite)
      s.lobby.sendInvite({ to: n, from: s.me.username, room: roomRef.current, beat: cfg.beat.id, bars: cfg.bars, turnOn: cfg.turnOn });
      setTimeout(() => { if (alive && !done.current) s.lobby.sendInvite({ to: n, from: s.me.username, room: roomRef.current, beat: cfg.beat.id, bars: cfg.bars, turnOn: cfg.turnOn }); }, 1500);
    };
    real.forEach((n) => void send(n));
    const off = s.lobby.onReply((r) => {
      if (r.room !== roomRef.current) return;
      setSt((x) => ({ ...x, [r.from]: r.ok ? "in" : "no" }));
      if (r.ok) setChosen((c) => c ?? r.from);
    });
    // 3) Saved status check: catches answers given from a push/notification and recovers after network drops
    const poll = window.setInterval(async () => {
      const list = Object.entries(ids.current); if (!list.length || done.current) return;
      const { data } = await supabase.from("beatroom_invites" as never).select("id,status,expires_at").in("id", list.map(([, i]) => i));
      for (const r of (data ?? []) as { id: string; status: string; expires_at: string }[]) {
        const n = list.find(([, i]) => i === r.id)?.[0]; if (!n) continue;
        const v: St | null = r.status === "accepted" ? "in" : r.status === "declined" ? "no" : r.status === "cancelled" ? "cancelled" : r.status === "expired" || (r.status === "pending" && new Date(r.expires_at).getTime() < Date.now()) ? "expired" : null;
        if (!v) continue;
        setSt((x) => (x[n] === v ? x : { ...x, [n]: v }));
        if (v === "in") setChosen((c) => c ?? n);
      }
    }, 2000);
    return () => { alive = false; off(); clearInterval(poll); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const clearKey = () => { done.current = true; try { sessionStorage.removeItem(key); } catch { /* ignore */ } };
  const cancel = () => { if (!chosen) { void supabase.rpc("cancel_room_invites" as never, { _room: roomRef.current } as never); real.forEach((n) => s.lobby.cancelInvite(n, roomRef.current)); } clearKey(); s.pop(); };
  // Other invites stay open: a second Buddy can still join the room later (max 3 people)
  const go = (who: string) => { clearKey(); s.replace({ k: "call", cfg: { ...cfg, participants: [s.me.name, who], room: roomRef.current, host: true } }); };
  useEffect(() => { if (!chosen) return; const t = setTimeout(() => go(chosen), 900); return () => clearTimeout(t); }, [chosen]); // eslint-disable-line react-hooks/exhaustive-deps
  const allNo = !chosen && Object.values(st).every((v) => v === "no" || v === "expired" || v === "failed" || v === "cancelled");
  const label = { sending: "Sending…", cancelled: "Cancelled", sent: "Invite sent", in: "Accepted", no: "Declined", off: "Offline · push sent", expired: "Expired", failed: "Not sent" } as const;
  const one = cfg.invited.length === 1 ? cfg.invited[0]! : null;
  const oneSt = one ? st[one] : null;
  const title = chosen ? `@${chosen} accepted` : one ? (oneSt === "no" ? `@${one} declined` : oneSt === "expired" ? "Invite expired" : oneSt === "failed" ? "Invite not sent" : oneSt === "cancelled" ? "Invite cancelled" : `Waiting for @${one}…`) : allNo ? "Nobody joined" : "Waiting for your Buddies…";
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center overflow-x-hidden bg-background px-6 safe-top animate-fade-up md:px-[max(1.5rem,calc((100%-30rem)/2))]">
      <div className="mt-2 flex w-full"><button onClick={cancel} aria-label="Cancel" className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><X className="h-5 w-5" /></button></div>
      <div className="mt-6 scale-75"><LoaderLogo /></div>
      {one && <div className="-mt-2 mb-3"><Avatar name={one} photo={s.real(one)?.profile.avatar_url ?? null} size={72} /></div>}
      <p className="text-center font-display text-2xl font-bold">{title}</p>
      <p className="text-sm text-muted-foreground">{chosen ? "Connecting…" : allNo ? "You can go back and try again" : "Invite sent · waiting for an answer"}</p>
      <div className="no-scrollbar mt-5 w-full flex-1 space-y-2 overflow-y-auto">
        {cfg.invited.map((n) => { const v = st[n] ?? "no"; const ok = v === "in"; return (
          <div key={n} className={`flex min-w-0 items-center gap-3 rounded-2xl border p-3 transition-all duration-500 ${ok ? "border-purple/60 bg-purple/10" : "border-border bg-surface"}`}>
            <Avatar name={n} photo={s.real(n)?.profile.avatar_url ?? null} size={38} /><span className="min-w-0 flex-1 truncate font-semibold">{n}</span>
            <span className={`flex shrink-0 items-center gap-1 text-xs font-semibold ${ok ? "text-purple-light" : "text-muted-foreground"}`}>{ok ? <><Check className="h-3.5 w-3.5" />Joined</> : <>{(v === "sent" || v === "sending") && <Wave playing bars={3} tall={10} color="bg-muted-foreground" />}{label[v]}</>}</span>
          </div>); })}
      </div>
      <div className="w-full space-y-2 pt-3 safe-bottom">
        {!chosen && <button onClick={cancel} className="press w-full rounded-full bg-surface py-3.5 font-semibold">{allNo ? "Back" : "Cancel invitation"}</button>}
        <button disabled={!chosen} onClick={() => chosen && go(chosen)} className={`press w-full rounded-full py-4 font-display text-lg font-bold ${chosen ? "bg-primary glow-red" : "bg-surface-2 text-muted-foreground"}`}>Start now</button>
      </div>
    </div>
  );
}

function MockWaiting({ cfg }: { cfg: SessionCfg }) {
  const s = useStore();
  // Prototipo: entra sempre un solo invitato (preferibilmente online, scelto in modo deterministico)
  const chosen = useMemo(() => cfg.invited.find((n) => s.buddies.find((b) => b.name === n)?.online) ?? cfg.invited[0]!, [cfg.invited]); // eslint-disable-line react-hooks/exhaustive-deps
  const [st, setSt] = useState<Record<string, "sent" | "seen" | "in" | "no">>(() => Object.fromEntries(cfg.invited.map((n) => [n, "sent"])));
  useEffect(() => {
    const ts: number[] = [];
    cfg.invited.forEach((n, i) => {
      ts.push(window.setTimeout(() => setSt((x) => ({ ...x, [n]: x[n] === "sent" ? "seen" : x[n]! })), 600 + i * 250));
      if (n === chosen) ts.push(window.setTimeout(() => setSt((x) => ({ ...x, [n]: "in" })), 2200));
    });
    return () => ts.forEach(clearTimeout);
  }, [cfg.invited, chosen]);
  const joined = st[chosen] === "in";
  const go = () => s.replace({ k: "call", cfg: { ...cfg, participants: [s.me.name, chosen] } });
  useEffect(() => { if (!joined) return; const t = setTimeout(go, 1300); return () => clearTimeout(t); }, [joined]); // eslint-disable-line react-hooks/exhaustive-deps
  const label = { sent: "Invite sent", seen: "Waiting", in: "Joined", no: "Not joined" } as const;
  const order = [chosen, ...cfg.invited.filter((n) => n !== chosen)];
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center overflow-x-hidden bg-background px-6 safe-top animate-fade-up md:px-[max(1.5rem,calc((100%-30rem)/2))]">
      <div className="mt-2 flex w-full"><button onClick={s.pop} aria-label="Cancel" className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><X className="h-5 w-5" /></button></div>
      <div className="mt-6 scale-75"><LoaderLogo /></div>
      <p className="font-display text-2xl font-bold">{joined ? `${chosen} joined` : "Invites sent…"}</p>
      <p className="text-sm text-muted-foreground">{joined ? 1 : 0}/{cfg.invited.length} joined · {cfg.invited.length} {cfg.invited.length === 1 ? "invite" : "invites"}</p>
      <div className="no-scrollbar mt-5 w-full flex-1 space-y-2 overflow-y-auto">
        {order.map((n) => { const v = st[n] ?? "sent"; const ok = v === "in"; const off = !s.buddies.find((b) => b.name === n)?.online; return (
          <div key={n} className={`flex min-w-0 items-center gap-3 rounded-2xl border p-3 transition-all duration-500 ${ok ? "border-purple/60 bg-purple/10" : "border-border bg-surface"}`}>
            <Avatar name={n} size={38} /><span className="min-w-0 flex-1 truncate font-semibold">{n}{off && <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">offline</span>}</span>
            <span className={`flex shrink-0 items-center gap-1 text-xs font-semibold ${ok ? "text-purple-light" : "text-muted-foreground"}`}>{ok ? <><Check className="h-3.5 w-3.5" />Joined</> : <>{v === "seen" && <Wave playing bars={3} tall={10} color="bg-muted-foreground" />}{joined && n !== chosen ? "Not joined" : label[v]}</>}</span>
          </div>); })}
      </div>
      <div className="w-full pt-3 safe-bottom">
        <button disabled={!joined} onClick={go} className={`press w-full rounded-full py-4 font-display text-lg font-bold ${joined ? "bg-primary glow-red" : "bg-surface-2 text-muted-foreground"}`}>Start now</button>
      </div>
    </div>
  );
}

/** Turn indicators are retired in the call UI; turn logic stays dormant. */
const TURNS = false as boolean;
/** Stable component identity: parent clock updates must never replace a pressed button. */
function IBtn({ label, on, onClick, children, danger, disabled, primary = false }: { label: string; on?: boolean; onClick: () => void; children: React.ReactNode; danger?: boolean; disabled?: boolean; primary?: boolean }) {
  return <Button variant="glass" size="icon" aria-label={label} title={label} aria-pressed={on} disabled={disabled}
    onClick={(e) => { e.stopPropagation(); onClick(); }}
    className={`${primary ? "h-14 w-14" : "h-11 w-11"} shrink-0 rounded-full ${danger || on ? "text-primary" : ""}`}>{children}</Button>;
}

export function CallScreen({ cfg }: { cfg: SessionCfg }) {
  const s = useStore();
  const ps0 = cfg.participants;
  const meName = ps0[0] ?? s.me.username;
  const actions = useRef(createCallActionLock()).current;
  const meId = s.me.username; // beat control is keyed by username on every device
  const other0 = cfg.room ? ps0[1] : undefined;
  const [bs, setBs] = useState<BeatState>(() => ({ beat: cfg.beat.id, playing: true, host: cfg.room && !cfg.host && other0 ? other0 : meId, rev: 0 }));
  const beat = beatById(bs.beat);
  const beatOn = bs.playing;
  const barMs = 240000 / beat.bpm;
  const turnMs = barMs * cfg.bars;
  const [secs, setSecs] = useState(0);
  const [muted, setMuted] = useState(false);
  const other = cfg.room ? ps0[1] : undefined;
  const [video, setVideo] = useState(false);
  const cam = useCamera(video);
  const mic = useMic(!!cfg.room || !!cfg.bot, muted);
  const rtc = useRoom(cfg.room, s.me.username, other, !!cfg.host, cam.stream, mic.stream, muted);
  // Up to 3 people: anyone who joins later is added; anyone who leaves is removed at once
  // (1-to-1 keeps the other person so the end-of-session flow still runs)
  const peerKey = Object.keys(rtc.peers).sort().join(",");
  const [leftNames, setLeftNames] = useState<Set<string>>(new Set());
  const goneKey0 = [...rtc.gone].sort().join(",") + "|" + [...leftNames].sort().join(",");
  const ps = useMemo(() => {
    const all = [...ps0, ...Object.keys(rtc.peers).filter((x) => !ps0.includes(x))];
    if (!cfg.room) return all.slice(0, 3);
    const live = all.filter((x, i) => i === 0 || (!leftNames.has(x) && (!!rtc.peers[x] || !rtc.gone.has(x))));
    return (live.length >= 2 ? live : all.filter((x) => !leftNames.has(x) || x === ps0[1]).slice(0, 2)).slice(0, 3);
  }, [peerKey, goneKey0]); // eslint-disable-line react-hooks/exhaustive-deps
  const bsRef = useRef(bs); bsRef.current = bs;
  const roomVis = useRoomVisibility(cfg.room, cfg.host ? (cfg.vis ?? "private") : undefined);
  const isPublic = !!cfg.room && roomVis === "public";
  const announced = useRef(false);
  useEffect(() => { if (isPublic && cfg.host && cfg.room && !announced.current) { announced.current = true; s.lobby.sendLive(cfg.room); } }, [isPublic]); // eslint-disable-line react-hooks/exhaustive-deps
  const viewers = useLiveBroadcast(cfg.room, s.me.username, isPublic, cam.stream, mic.stream, bs);
  // Verified participation time: credited server-side while another real participant is present
  useFreestyleTime(cfg.room, !!cfg.room && !cfg.bot);
  useLiveRow(cfg.room, !!cfg.host, s.uid, { title: `${ps.join(" vs ")}`, participants: ps, participantIds: [s.uid ?? "", ...ps.slice(1).map((u) => s.profiles.find((p) => p.username === u)?.id ?? "")].filter(Boolean), beat: bs.beat, vis: cfg.vis ?? "private", viewers });
  // Real recording: beat + my mic + remote voice, mixed on this device. Needs the others' consent.
  const [rec, setRec] = useState<"off" | "asking" | "on" | "saving">("off");
  const [peerRec, setPeerRec] = useState(false);
  const [askFrom, setAskFrom] = useState<string | null>(null);
  const recRef = useRef<Rec | null>(null);
  const recWork = useRef<Promise<void> | null>(null);
  const recordings = useRef(new SessionRecordings()).current;
  const activeDraft = useRef<string | null>(null);
  const participantHistory = useRef(new Set([s.me.username, ...ps0.slice(1)]));
  ps.slice(1).forEach((n) => participantHistory.current.add(n));
  useEffect(() => {
    const id = activeDraft.current;
    const draft = recordings.snapshot().find((d) => d.id === id);
    if (draft) recordings.update(draft.id, { participants: [...new Set([...draft.participants, s.me.username, ...ps.slice(1)])] });
  }, [peerKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const played = useRef<Record<string, number>>({});
  const samplePlayback = useRef<() => void>(() => {});
  const recAlive = useRef(true);
  // Live view of every participant for the split-screen recording (read each frame, so camera on/off is followed)
  const tilesRef = useRef<() => Tile[]>(() => []);
  tilesRef.current = () => ps.map((n, i) => i === 0 ? { stream: cam.stream, name: n } : { stream: rtc.peers[n]?.cam ? rtc.peers[n]?.video ?? null : null, name: n });
  const recSt = useRef(rec); recSt.current = rec;
  // Words really shown during the active recording, timed from its start, so the published Freel replays them.
  const wordNow = useRef("");
  const wordLog = useRef<{ id: string; t0: number; cues: WordCue[] } | null>(null);
  const noteWord = useCallback((w: string) => {
    wordNow.current = w;
    const log = wordLog.current;
    if (!log || activeDraft.current !== log.id) return;
    const next = addWordCue(log.cues, (performance.now() - log.t0) / 1000, w);
    if (next !== log.cues) { log.cues = next; recordings.update(log.id, { words: next }); }
  }, [recordings]);
  const askT = useRef<number | undefined>(undefined);
  const beginRec = async () => {
    if (recWork.current) return recWork.current;
    const work = (async () => {
      try {
        const anyCam = !!cam.stream || Object.values(rtc.peers).some((p) => p.cam);
        const draft = recordings.create(bsRef.current.beat, [s.me.username, ...ps.slice(1)]);
        activeDraft.current = draft.id;
        let recording: Rec;
        try { recording = await startRecording(s.beatEl(), [mic.stream, ...rtc.remoteAudios], anyCam ? { tiles: () => tilesRef.current() } : undefined); }
        catch (e) { recordings.update(draft.id, { status: "error", error: e instanceof Error ? e.message : "Recording couldn't start." }); activeDraft.current = null; throw e; }
        if (!recAlive.current || endingRef.current) { void recordings.finalize(draft.id, recording.stop()); activeDraft.current = null; return; }
        recRef.current = recording; recSt.current = "on"; setRec("on"); rtc.sendCtl({ t: "rec-on" });
        wordLog.current = { id: draft.id, t0: performance.now(), cues: addWordCue([], 0, wordNow.current) };
        recordings.update(draft.id, { words: wordLog.current.cues });
        s.toast(`Recording ${draft.number} started`);
      } catch (e) { console.error("[rec]", e); if (recAlive.current) { setRec("off"); s.toast(e instanceof Error ? e.message : "Recording couldn't start"); } }
    })();
    recWork.current = work;
    try { await work; } finally { recWork.current = null; }
  };
  const beginRecRef = useRef(beginRec); beginRecRef.current = beginRec;
  const oks = useRef(new Set<string>());
  const endingRef = useRef(false);
  const endRef = useRef<(v?: boolean) => Promise<void>>(async () => {});
  useEffect(() => rtc.onCtl((p) => {
    if (p.t === "rec-ask") setAskFrom(p.from);
    else if (p.t === "turn" && p.name) { const idx = p.name === s.me.username ? 0 : ps.indexOf(p.name); if (idx >= 0) setTurn((t) => ({ idx, el: 0, count: t.count + 1, per: { ...t.per, [p.name!]: (t.per[p.name!] ?? 0) + 1 } })); }
    else if (p.t === "rec-ok") {
      oks.current.add(p.from);
      const need = Object.keys(rtc.peers);
      if (recSt.current === "asking" && need.every((n) => oks.current.has(n))) { clearTimeout(askT.current); recSt.current = "on"; void beginRecRef.current(); }
    }
    else if (p.t === "rec-no") { clearTimeout(askT.current); setRec((r) => (r === "asking" ? "off" : r)); s.toast(`@${p.from} declined recording`); }
    else if (p.t === "rec-on") setPeerRec(true);
    else if (p.t === "rec-off") setPeerRec(false);
    else if (p.t === "beat-req") { if ((!p.to || p.to === meId) && bsRef.current.host === meId) setBeatReq(p.from); }
    else if (p.t === "beat-no") { if (p.to && p.to !== meId) return; setReqPending(false); s.toast(`@${p.from} kept beat control`); }
    else if (p.t === "leave") {
      if (ps.length <= 2) { if (!endingRef.current) { s.toast(`@${p.from} has left the room`); setTimeout(() => void endRef.current(false), 1200); } }
      else setLeftNames((x) => new Set(x).add(p.from));
    }
  }), [rtc.onCtl, mic.stream, rtc.remoteAudios.length, peerKey, ps]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { rtc.remoteAudios.forEach((a) => recRef.current?.addStream(a)); }, [rtc.remoteAudios.map((a) => `${a.id}:${a.getAudioTracks()[0]?.id ?? ""}`).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (mic.stream) recRef.current?.addStream(mic.stream); }, [mic.stream]);
  const [recBusy, setRecBusy] = useState(false);
  const toggleRec = async () => {
    if (!actions.acquire("record")) return;
    try {
      if (recSt.current === "on") {
        const r = recRef.current; recRef.current = null; recSt.current = "off";
        setRec("off"); setRecBusy(true); rtc.sendCtl({ t: "rec-off" });
        const id = activeDraft.current; activeDraft.current = null;
        if (id && r) {
          const draft = recordings.snapshot().find((d) => d.id === id);
          void recordings.finalize(id, r.stop())?.then((result) => {
            if (recAlive.current) s.toast(result ? `Recording ${draft?.number} saved temporarily` : "No audio was recorded");
          });
        }
        return;
      }
      if (recSt.current !== "off") return;
      if (cfg.bot) { setRecBusy(true); await beginRec(); return; }
      if (!Object.keys(rtc.peers).length) { s.toast("Wait for your Buddy to join before recording"); return; }
      oks.current = new Set(); recSt.current = "asking"; setRec("asking"); rtc.sendCtl({ t: "rec-ask" });
      askT.current = window.setTimeout(() => { setRec((r) => (r === "asking" ? "off" : r)); s.toast("No answer — recording not started"); }, 20000);
    } finally { setRecBusy(false); actions.release("record"); }
  };
  useEffect(() => { recAlive.current = true; return () => { recAlive.current = false; clearTimeout(askT.current); const r = recRef.current; recRef.current = null; const id = activeDraft.current; activeDraft.current = null; if (r && id) void recordings.finalize(id, r.stop()); }; }, []);
  useEffect(() => { if (mic.error) s.toast(mic.error === "denied" ? "Microphone access is blocked" : "Microphone couldn't start"); }, [mic.error]); // eslint-disable-line react-hooks/exhaustive-deps
  const applyBeat = (p: Partial<BeatState>) => { const n = { ...bsRef.current, ...p, rev: Math.max(Date.now(), bsRef.current.rev + 1) }; bsRef.current = n; setBs(n); rtc.sendBeat(n); };
  // Seeks travel with the shared beat state; recent ones are applied (with elapsed time) so positions stay aligned
  const lastSeek = useRef(0);
  useEffect(() => {
    const b = rtc.beatIn; if (!b || b.rev <= bs.rev) return;
    setBs(b);
    if (b.seek && b.seek.at > lastSeek.current && Date.now() - b.seek.at < 5000) { lastSeek.current = b.seek.at; const t = b.seek.t + (b.playing ? (Date.now() - b.seek.at) / 1000 : 0); window.setTimeout(() => s.audio.seek(t), 50); }
  }, [rtc.beatIn]); // eslint-disable-line react-hooks/exhaustive-deps
  const [beatReq, setBeatReq] = useState<string | null>(null);
  const [reqPending, setReqPending] = useState(false);
  useEffect(() => { setReqPending(false); setBeatReq(null); }, [bs.host]);
  /** One active invite per person: sent time; resend allowed after 30s; cleared when they join. */
  const [invited, setInvited] = useState<Record<string, number>>({});
  const [, tick] = useState(0);
  useEffect(() => { if (!Object.keys(invited).length) return; const i = window.setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(i); }, [invited]);
  const inviteWait = (who: string) => { const at = invited[who]; return at ? Math.max(0, 30 - Math.floor((Date.now() - at) / 1000)) : -1; };
  /** Invite one more person into this same room: reuses the saved invite + live lobby invite. */
  const inviteMore = async (who: string) => {
    if (!cfg.room || inviteWait(who) > 0 || !actions.acquire(`invite:${who}`)) return;
    setInvited((x) => ({ ...x, [who]: Date.now() }));
    try {
      const { data, error } = await supabase.rpc("send_invite" as never, { _to_username: who, _room: cfg.room, _beat: bsRef.current.beat, _bars: cfg.bars, _turn_on: false } as never);
      if (error || !data) throw new Error(error ? "Invite not sent — try again" : `@${who} can't receive Beat Room invites.`);
      s.lobby.sendInvite({ to: who, from: s.me.username, room: cfg.room, beat: bsRef.current.beat, bars: cfg.bars, turnOn: false });
      s.toast(`Waiting for @${who}`);
    } catch (e) {
      setInvited((x) => { const y = { ...x }; delete y[who]; return y; });
      s.toast(e instanceof Error ? e.message : "Invite not sent — try again");
    } finally { actions.release(`invite:${who}`); }
  };
  const [picker, setPicker] = useState(false);
  const goneKey = [...rtc.gone].sort().join(",");
  const prevGone = useRef(new Set<string>());
  useEffect(() => { rtc.gone.forEach((n) => { if (!prevGone.current.has(n)) s.toast(`${n} left the room`); }); prevGone.current = new Set(rtc.gone); }, [goneKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const prevPeers = useRef(new Set<string>());
  useEffect(() => { const now = new Set(Object.keys(rtc.peers)); now.forEach((n) => { if (!prevPeers.current.has(n) && !ps0.includes(n)) s.toast(`${n} joined the room`); }); setLeftNames((x) => { if (![...now].some((n) => x.has(n))) return x; const y = new Set(x); now.forEach((n) => y.delete(n)); return y; }); setInvited((x) => { if (![...now].some((n) => n in x)) return x; const y = { ...x }; now.forEach((n) => delete y[n]); return y; }); prevPeers.current = now; }, [peerKey]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Host decides turns: tap a participant to give them the turn. */
  const giveTurn = (i: number) => { if (!cfg.room || !cfg.host || !TURNS) return; const n = ps[i]!; setTurn((t) => ({ idx: i, el: 0, count: t.count + 1, per: { ...t.per, [n]: (t.per[n] ?? 0) + 1 } })); rtc.sendCtl({ t: "turn", name: n === meName ? s.me.username : n }); };
  const [panel, setPanel] = useState(false);
  const [exit, setExit] = useState(false);
  const [turn, setTurn] = useState(() => { const i0 = cfg.room && !cfg.host ? 1 : 0; return { idx: i0, el: 0, count: 1, per: { [ps[i0]!]: 1 } as Record<string, number> }; });
  const beatPos = useRef(0);
  const [, force] = useState(0);
  useEffect(() => { s.setPlaying(false); const i = setInterval(() => setSecs((x) => x + 1), 1000); return () => clearInterval(i); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!beatOn) return;
    const i = setInterval(() => {
      beatPos.current += 0.1; if (panel && !isDbBeat(beat)) force((x) => x + 1);
      if (!TURNS) return;
      setTurn((t) => {
        const el = t.el + 100;
        if (el < turnMs) return { ...t, el };
        const idx = (t.idx + 1) % ps.length, n = ps[idx]!;
        return { idx, el: 0, count: t.count + 1, per: { ...t.per, [n]: (t.per[n] ?? 0) + 1 } };
      });
    }, 100);
    return () => clearInterval(i);
  }, [beatOn, TURNS, turnMs, ps, panel, beat.id]);
  const bar = Math.min(cfg.bars, Math.floor(turn.el / barMs) + 1);
  const activeName = ps[turn.idx]!;
  const mine = TURNS && turn.idx === 0;
  // Beat control follows the freestyle turn when turns are on; otherwise it is passed by hand
  const beatHost = TURNS ? activeName : bs.host;
  const isBeatHost = beatHost === meId || beatHost === meName;
  const firstHost = useRef(true);
  useEffect(() => { if (firstHost.current) { firstHost.current = false; return; } if (isBeatHost) s.toast("You control the beat now"); }, [isBeatHost]); // eslint-disable-line react-hooks/exhaustive-deps
  const firstBeat = useRef(true);
  useEffect(() => { if (firstBeat.current) { firstBeat.current = false; return; } s.toast(`Beat changed to ${beat.title}`); }, [bs.beat]); // eslint-disable-line react-hooks/exhaustive-deps
  // Real uploaded beats play their actual audio through the shared player; demo beats stay simulated
  useEffect(() => {
    if (!isDbBeat(beat)) { if (s.playing) s.setPlaying(false); return; }
    if (s.current?.id !== beat.id) { if (bs.playing) s.play(beat); }
    else if (s.playing !== bs.playing) s.setPlaying(bs.playing);
  }, [bs.beat, bs.playing, s.current?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Real audio progress only: monotonic elapsed time corroborated by media position.
  useEffect(() => {
    const el = s.beatEl(); if (!el || !isDbBeat(beat)) return;
    let at = performance.now(), position = el.currentTime;
    let active = !el.paused && !el.seeking && el.readyState >= 3;
    const sample = () => {
      const now = performance.now(), pos = el.currentTime;
      const dt = playbackDelta((now - at) / 1000, pos - position, active && !el.seeking);
      if (dt > 0) played.current[beat.id] = (played.current[beat.id] ?? 0) + dt;
      at = now; position = pos;
      active = !el.paused && !el.seeking && el.readyState >= 3;
    };
    const boundary = () => { sample(); active = !el.paused && !el.seeking && el.readyState >= 3; };
    const buffer = () => { sample(); active = false; };
    const resetPosition = () => { active = false; at = performance.now(); position = el.currentTime; };
    const events = ["playing", "pause", "ended", "seeked"];
    events.forEach((event) => el.addEventListener(event, boundary));
    el.addEventListener("seeking", resetPosition);
    el.addEventListener("waiting", buffer); el.addEventListener("stalled", buffer);
    const timer = window.setInterval(sample, 250); samplePlayback.current = sample;
    return () => { sample(); clearInterval(timer); events.forEach((event) => el.removeEventListener(event, boundary)); el.removeEventListener("seeking", resetPosition); el.removeEventListener("waiting", buffer); el.removeEventListener("stalled", buffer); samplePlayback.current = () => {}; };
  }, [beat.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { s.stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Demo partner: when they hold the beat, they pick one and hand control back after a few seconds
  useEffect(() => {
    if (cfg.room || TURNS || bs.host === meId) return;
    const t = window.setTimeout(() => { const pool = roomBeats().filter((x) => x.id !== bs.beat); const nb = pool[Math.floor(Math.random() * pool.length)] ?? beat; applyBeat({ beat: nb.id, playing: true, host: meId }); }, 4000);
    return () => clearTimeout(t);
  }, [bs.host, cfg.room, TURNS]); // eslint-disable-line react-hooks/exhaustive-deps
  const passTo = ps.find((x) => x !== meName) ?? meName;
  const hostLabel = isBeatHost ? "You control the beat" : `@${beatHost} controls the beat`;
  const feed = (i: number) => {
    if (i === 0) {
      if (cam.stream) return <VideoEl stream={cam.stream} />;
    } else {
      if (!cfg.room && !cfg.bot) return <Silhouette />;
      const pr = rtc.peers[ps[i]!];
      if (pr?.video && pr.cam) return <VideoEl stream={pr.video} />;
    }
    const participant = ps[i] ?? "";
    const msg = i === 0 ? (!video ? null : cam.error ? CAM_MSG[cam.error] : "Starting camera…")
      : cfg.bot ? "Bot" : rtc.gone.has(participant) ? "Left the room · waiting to rejoin" : !rtc.present.has(participant) ? "Joining…" : rtc.peers[participant]?.failed ? "Connection lost · retrying…" : rtc.peers[participant]?.state === "reconnecting" ? "Reconnecting…" : rtc.peers[participant]?.state !== "connected" ? "Connecting…" : rtc.peers[participant]?.cam === false ? null : "Connecting video…";
    return <div className="absolute inset-0 grid place-items-center bg-surface p-3"><div className="flex flex-col items-center gap-2 text-center"><Avatar name={ps[i]!} photo={photoOf(s, ps[i]!, i)} size={72} /><span className="max-w-[16rem] text-xs text-muted-foreground">{msg}</span>
      {i === 0 && video && cam.error && <>{cam.error === "denied" && <span className="max-w-[16rem] text-[11px] text-muted-foreground">{camHelp()}</span>}<Button onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); cam.retry(); }} className="pointer-events-auto relative z-10 rounded-full" variant="secondary">Try again</Button></>}</div></div>;
  };
  const end = async (voluntary = true) => {
    if (endingRef.current) return; endingRef.current = true;
    // The recorder closes only its own mix; unmount releases call tracks and connections immediately.
    clearTimeout(askT.current);
    samplePlayback.current();
    if (voluntary && cfg.room) rtc.sendCtl({ t: "leave" });
    const cur = recRef.current; recRef.current = null;
    const id = activeDraft.current; activeDraft.current = null;
    if (cur && id) { rtc.sendCtl({ t: "rec-off" }); void recordings.finalize(id, cur.stop()); }
    try { s.beatEl()?.pause(); } catch { /* ignore */ }
    const sum: Summary = { cfg: { ...cfg, beat, participants: [...participantHistory.current] }, secs, recordings, played: { ...played.current } };
    s.replace({ k: "end", sum });
  };
  endRef.current = end;
  // Fallback if the leave message was missed: the other person stayed gone well past a normal reconnect
  const otherGone = !!cfg.room && ps.length === 2 && rtc.left;
  useEffect(() => { if (!otherGone) return; const t = setTimeout(() => { if (!endingRef.current) { s.toast(`@${ps[1]} has left the room`); void endRef.current(false); } }, 45000); return () => clearTimeout(t); }, [otherGone]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = ps.length;
  const beatDur = durSecs(beat.duration);
  const realBeat = isDbBeat(beat) && s.current?.id === beat.id;
  const pos = realBeat ? s.audio.time : beatPos.current % beatDur;
  const dur = realBeat ? s.audio.dur || beatDur : beatDur;
  const desk = useIsDesktop();
  const [focus, setFocus] = useState<string | null>(null);
  // Glass control panel: hidden by default, collapses by itself after a few idle seconds
  const [ctrl, setCtrl] = useState(false);
  const ctrlT = useRef<number | undefined>(undefined);
  // One timer: reset on every interaction, paused while the beat panel or a menu is open.
  const holdRef = useRef(false);
  const bump = () => { clearTimeout(ctrlT.current); if (holdRef.current) return; ctrlT.current = window.setTimeout(() => setCtrl(false), CALL_REVEAL_MS); };
  const [inviteOpen, setInviteOpen] = useState(false);
  const seekTo = (t: number) => { s.audio.seek(t); lastSeek.current = Date.now(); applyBeat({ seek: { t, at: lastSeek.current } }); };
  const requestT = useRef<number | undefined>(undefined);
  const nextT = useRef<number | undefined>(undefined);
  useEffect(() => { if (!reqPending) { actions.release("request"); clearTimeout(requestT.current); } }, [reqPending, actions]);
  useEffect(() => () => { clearTimeout(requestT.current); clearTimeout(nextT.current); }, []);
  const requestControl = () => {
    if (reqPending || !actions.acquire("request")) return;
    setReqPending(true); rtc.sendCtl({ t: "beat-req", to: bsRef.current.host });
    requestT.current = window.setTimeout(() => { actions.release("request"); setReqPending(false); }, 20000);
  };
  const badge = (p: string, main = false) => {
    const i = ps.indexOf(p);
    const cameraOff = i === 0 ? !video : cfg.bot ? true : rtc.peers[p]?.cam === false;
    const microphoneOff = i === 0 ? muted : cfg.bot ? true : rtc.peers[p]?.mic === false;
    return <div data-participant-status={p} className={`pointer-events-none absolute left-2 ${main ? "bottom-[calc(env(safe-area-inset-bottom)+7rem)]" : "bottom-2"} flex max-w-[calc(100%-1rem)] flex-wrap items-center gap-1 rounded-full bg-background/50 px-2 py-1 text-[11px] font-semibold backdrop-blur`}>
      <span className={`${i === 0 ? "shrink-0" : "min-w-0 truncate"}`}>{i === 0 ? "You" : p}</span>
      {(cameraOff || microphoneOff) && <span className="flex shrink-0 items-center gap-1.5">
        {cameraOff && <span className="h-4 w-4"><CallDeviceIcon device="camera" off indicator /></span>}
        {microphoneOff && <span className="h-4 w-4"><CallDeviceIcon device="microphone" off indicator /></span>}
      </span>}
    </div>;
  };
  const view = (p: string, main = false) => {
    const i = ps.indexOf(p);
    return (
      <>
        {feed(i)}
        {badge(p, main)}
      </>
    );
  };
  const glass = "call-glass";
  const inviteable = s.buddies.filter((b) => s.real(b.name) && !ps.includes(b.name));
  const recent = useRef<string[]>([]);
  useEffect(() => { recent.current = [bs.beat, ...recent.current.filter((x) => x !== bs.beat)].slice(0, 4); }, [bs.beat]);
  const advance = () => {
    const q = (bsRef.current.queue ?? []).filter((id) => BEATS.some((b) => b.id === id));
    const nx = pickNext({ queue: q, shuffle: !!bsRef.current.shuffle, current: bsRef.current.beat, pool: roomBeats().map((b) => b.id), recent: recent.current });
    if (!nx) return false;
    beatPos.current = 0; applyBeat({ beat: nx.beat, playing: true, queue: nx.queue }); return true;
  };
  const nextBeat = () => {
    if (!isBeatHost) { s.toast(cfg.room ? "Request Beat Control to change the beat" : "Your partner controls the beat"); return; }
    if (!actions.acquire("next")) return;
    nextT.current = window.setTimeout(() => actions.release("next"), 150);
    if (!advance()) s.toast("No other beats available");
  };
  // When the beat finishes, only the beat controller advances (queue or shuffle) — one change for everyone.
  const advRef = useRef(advance); advRef.current = advance;
  const hostRef = useRef(isBeatHost); hostRef.current = isBeatHost;
  useEffect(() => {
    const el = s.beatEl(); if (!el) return;
    const on = () => { if (hostRef.current && actions.acquire("next")) { advRef.current(); window.setTimeout(() => actions.release("next"), 300); } };
    el.addEventListener("ended", on); return () => el.removeEventListener("ended", on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const chat = useLiveChat(cfg.room, isPublic, s.me.username);
  const [menu, setMenu] = useState<Beat | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const beatListEl = useRef<HTMLDivElement>(null);
  const listScroll = useRef({ library: 0, queue: 0 });
  const toggleBeatSection = () => {
    listScroll.current[queueOpen ? "queue" : "library"] = beatListEl.current?.scrollTop ?? 0;
    setQueueOpen((v) => !v);
  };
  useLayoutEffect(() => {
    if (beatListEl.current) beatListEl.current.scrollTop = listScroll.current[queueOpen ? "queue" : "library"];
  }, [queueOpen]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [qPick, setQPick] = useState(false);
  const pressT = useRef<number | undefined>(undefined);
  const longed = useRef(false);
  const queue = useMemo(() => (bs.queue ?? []).filter((id) => BEATS.some((b) => b.id === id)), [bs.queue, BEATS.length]);
  const setQueue = (q: string[]) => applyBeat({ queue: q });
  // 1:1 → remote full screen, me in the floating card (tap card to swap). 3 people → remote tiles fill, me floating.
  const remotes = ps.slice(1);
  const solo = n === 1;
  const mainName = solo ? ps[0]! : remotes.length === 1 ? (focus === meName ? meName : remotes[0]!) : null;
  const pipName = solo ? null : remotes.length === 1 ? (mainName === meName ? remotes[0]! : meName) : meName;
  const mainVideo = mainName && mainName !== meName ? (rtc.peers[mainName]?.cam ? rtc.peers[mainName]?.video ?? null : null) : null;

  /** Shuffle only changes how the NEXT beat is chosen; the current beat and the queue stay untouched. */
  const toggleShuffle = () => {
    if (!isBeatHost) { if (cfg.room) requestControl(); else s.toast("Your partner controls the beat"); return; }
    const on = !bsRef.current.shuffle; applyBeat({ shuffle: on }); s.toast(on ? "Shuffle on" : "Shuffle off");
  };
  const addToQueue = (b: Beat) => { if (!isBeatHost) return; if (queue.includes(b.id)) { s.toast("Already in the queue"); return; } setQueue([...queue, b.id]); s.toast("Added to queue"); };
  const openBeatMenu = (b: Beat) => { setMenu(b); try { navigator.vibrate?.(10); } catch { /* optional haptics */ } };
  useEffect(() => () => clearTimeout(pressT.current), []);
  const library = useMemo(() => queueOpen ? queue.map((id) => BEATS.find((b) => b.id === id)).filter((b): b is Beat => !!b) : callLibrary(BEATS, s.saved, savedOnly), [queueOpen, queue, savedOnly, s.saved, BEATS.length]);
  const explore = useMemo(() => queueOpen || savedOnly ? null : exploreSections(BEATS, { genres: s.me.genres ?? [], saved: s.saved, order: GENRES }), [queueOpen, savedOnly, s.saved, s.me.genres, BEATS.length]);
  useEffect(() => { holdRef.current = panel || !!menu; if (ctrl) bump(); else clearTimeout(ctrlT.current); return () => clearTimeout(ctrlT.current); }, [ctrl, panel, menu]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="absolute inset-0 z-20 overflow-hidden bg-background" data-active-call onPointerDownCapture={() => { if (ctrl) bump(); }}>
      {Object.entries(rtc.peers).map(([nm, pr]) => pr.audio && <RemoteAudio key={nm} stream={pr.audio} />)}
      <div className="absolute inset-0" data-call-video onClick={(e) => { if ((e.target as HTMLElement).closest("button, input")) return; if (panel || menu) { setPanel(false); setMenu(null); return; } setCtrl((c) => !c); }}>
        {mainName ? (
          <div className="absolute inset-0">{mainVideo ? <><VideoEl stream={mainVideo} pip />{badge(mainName, true)}</> : view(mainName, true)}</div>
        ) : (
          <div className="absolute inset-0 grid grid-rows-2 gap-1 lg:grid-cols-2 lg:grid-rows-1">
            {remotes.map((p, i) => {
              const stream = rtc.peers[p]?.cam ? rtc.peers[p]?.video : null;
              return <div key={p} className="relative overflow-hidden bg-surface animate-in fade-in duration-150">
                {stream ? <><VideoEl stream={stream} pip={i === 0} />{badge(p, i === remotes.length - 1)}</> : view(p, i === remotes.length - 1)}
              </div>;
            })}
          </div>
        )}
        <CallWord beatId={beat.id} bpm={beat.bpm} onWord={noteWord} seconds={() => realBeat ? (s.current?.id === beat.id ? s.beatEl()?.currentTime ?? 0 : 0) : beatPos.current} />
      </div>
      {pipName && (
        <Pip onTap={() => { if (remotes.length === 1) setFocus((f) => (f === meName ? null : meName)); }}
          extra={pipName === meName && video && cam.stream ? (
            <Button variant="glass" size="icon" aria-label="Switch camera" title="Switch camera" disabled={cam.switching}
              onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}
              onClick={async (e) => { e.stopPropagation(); bump(); if (!await cam.flip()) s.toast("Camera switch unavailable. Your current camera is kept when possible."); }}
              className="absolute right-1 top-1 h-12 w-12 rounded-full"><SwitchCamera className={`!h-[22px] !w-[22px] ${cam.switching ? "animate-pulse" : ""}`} /></Button>
          ) : null}>
          {view(pipName, false)}
        </Pip>
      )}

      <div aria-hidden={!ctrl} className="call-reveal absolute left-4 top-[max(1rem,calc(env(safe-area-inset-top)+0.5rem))] z-20 text-xs font-medium tabular-nums drop-shadow" data-call-timer>{fmt(secs)}</div>
      <div aria-hidden={!ctrl} className="call-reveal call-glass call-glass-cluster absolute left-3 top-[max(4rem,calc(env(safe-area-inset-top)+3.5rem))] z-20 flex flex-col gap-2 rounded-full" data-call-secondary>
        <IBtn label="Leave Call" danger onClick={() => setExit(true)}><LogOut /></IBtn>
        <IBtn label="Add person" disabled={!cfg.room || n >= 3} onClick={() => setInviteOpen(true)}><UserPlus /></IBtn>
        <div className="relative">
          <Button variant="glass" size="icon" aria-label={rec === "on" ? "Stop recording" : rec === "asking" ? "Awaiting recording consent" : "Record"} title={rec === "on" ? "Stop recording" : "Record"} aria-pressed={rec === "on"}
            disabled={(!cfg.room && !cfg.bot) || recBusy || rec === "saving" || rec === "asking"} onClick={(e) => { e.stopPropagation(); void toggleRec(); }}
            className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${rec === "on" ? "ring-2 ring-primary" : ""}`}>
            {rec === "on" ? <span className="h-5 w-5 rounded-[4px] bg-primary" /> : <span className={`h-7 w-7 rounded-full bg-primary ${rec === "asking" ? "animate-pulse" : ""}`} />}
          </Button>
          {rec === "on" && <span className="pointer-events-none absolute -right-1 -top-1 rounded-full bg-primary px-1 text-[8px] font-bold leading-4 text-primary-foreground">REC</span>}
        </div>
        <IBtn label={bs.shuffle ? "Shuffle on" : "Shuffle off"} on={!!bs.shuffle} onClick={toggleShuffle}><Shuffle /></IBtn>
      </div>
      <div className="pointer-events-none absolute left-4 top-[max(2.2rem,calc(env(safe-area-inset-top)+1.7rem))] z-10 flex items-center gap-2">
        {isPublic && <span className="flex items-center gap-1 text-[10px] font-bold text-primary">LIVE<Eye className="h-3 w-3" />{viewers}</span>}
        {(rec === "on" || peerRec) && <span aria-label="Recording active" className="h-1.5 w-1.5 rounded-full bg-primary" />}
      </div>

      <div data-call-primary className="pointer-events-none absolute inset-x-0 bottom-0 z-40 flex items-center justify-between px-7 pb-[max(1rem,calc(env(safe-area-inset-bottom)+0.5rem))] sm:mx-auto sm:max-w-md">
        <IBtn primary label={video ? "Turn off camera" : "Turn on camera"} on={!video} onClick={() => setVideo((v) => !v)}><span className="h-6 w-6"><CallDeviceIcon device="camera" off={!video} /></span></IBtn>
        <Button variant="glass" size="icon" aria-label="Beat panel" title="Beat panel" aria-expanded={panel} onClick={() => { setPanel((v) => !v); setMenu(null); }} className="call-logo grid h-[72px] w-[72px] shrink-0 place-items-center overflow-hidden rounded-full p-0.5">
          <img src={monochrome.url} alt="Beatroom" draggable={false} className={`call-vinyl block h-full w-full rounded-full object-cover object-center ${beatOn ? "" : "call-vinyl-paused"}`} />
        </Button>
        <IBtn primary label={muted ? "Turn on microphone" : "Turn off microphone"} on={muted} onClick={() => { mic.stream?.getAudioTracks().forEach((t) => { t.enabled = muted; }); setMuted((m) => !m); }}><span className="h-6 w-6"><CallDeviceIcon device="microphone" off={muted} /></span></IBtn>
      </div>

      {isPublic && !panel && !menu && <ChatOverlay msgs={chat.msgs} className="absolute bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] right-3 z-10" />}
      <section hidden={!panel} aria-label="Beat panel" className="call-glass call-beat-panel absolute inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] z-20 mx-auto flex max-h-[min(52dvh,27rem)] max-w-sm flex-col overflow-hidden rounded-3xl px-3 pb-7 pt-3">
          <div className="flex shrink-0 items-center justify-between px-3 pb-2">
            <Button variant="ghost" size="icon" aria-label={queueOpen ? "Beat library" : "View queue"} title={queueOpen ? "Beat library" : "View queue"} aria-pressed={queueOpen} onClick={toggleBeatSection} className="h-11 w-11 rounded-full">{queueOpen ? <Music2 /> : <ListMusic />}</Button>
            <Button variant="ghost" size="icon" aria-label={beatOn ? "Pause beat" : "Play beat"} title={beatOn ? "Pause beat" : "Play beat"} onClick={() => applyBeat({ playing: !bsRef.current.playing })} className="h-11 w-11 rounded-full bg-foreground text-background">{beatOn ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</Button>
            <Button variant="ghost" size="icon" aria-label="Next beat" title="Next beat" disabled={!isBeatHost} onClick={nextBeat} className="h-11 w-11 rounded-full"><SkipForward /></Button>
          </div>
          <div className="shrink-0 px-1 pb-3">
            <div className="flex items-center justify-between"><p className="min-w-0 truncate text-xs font-semibold">{queueOpen ? `Up next · ${queue.length}` : beat.title}</p><Button variant="ghost" size="icon" aria-label="Close beat panel" title="Close beat panel" onClick={() => setPanel(false)} className="h-11 w-11 rounded-full"><X /></Button></div>
            <input type="range" aria-label="Seek beat" min={0} max={dur || 0} step={0.1} value={Math.min(pos, dur || 0)} disabled={!isBeatHost || !realBeat} onChange={(e) => seekTo(Number(e.target.value))} className="h-5 w-full accent-primary disabled:opacity-50" />
            <div className="mt-1 flex justify-between text-[10px] tabular-nums text-foreground/70"><span>{fmt(pos)}</span><span>{fmt(dur)}</span></div>
            {!queueOpen && <div className="mt-2 flex gap-1" aria-label="Beat library filters">
              <Button variant="ghost" aria-pressed={!savedOnly} onClick={() => setSavedOnly(false)} className={`h-7 flex-1 rounded-full text-[11px] ${!savedOnly ? "bg-foreground/10" : ""}`}><Music2 />Explore</Button>
              <Button variant="ghost" aria-pressed={savedOnly} onClick={() => setSavedOnly(true)} className={`h-7 flex-1 rounded-full text-[11px] ${savedOnly ? "bg-foreground/10" : ""}`}><Bookmark />Saved</Button>
            </div>}
            {!isBeatHost && cfg.room && <Button variant="ghost" disabled={reqPending} onClick={requestControl} className="mt-1 h-8 w-full rounded-full text-xs"><Hand />{reqPending ? "Request sent…" : "Request Beat Control"}</Button>}
          </div>
          <div ref={beatListEl} className="call-beat-list no-scrollbar min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain pb-8" data-call-beat-list>
            {(() => {
              const row = (b: Beat, i: number, handle: React.ReactNode) => (
              <div className={`flex items-center gap-1 rounded-lg ${b.id === beat.id ? "bg-foreground/10" : ""}`}>
                {handle}
                <Button variant="ghost" size="icon" aria-label={`${s.saved.has(b.id) ? "Remove from Saved" : "Save beat"}: ${b.title}`} title={s.saved.has(b.id) ? "Remove from Saved" : "Save beat"} aria-pressed={s.saved.has(b.id)}
                  onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}
                  onClick={(e) => { e.stopPropagation(); clearTimeout(pressT.current); s.toggleSave(b); }}
                  className={`h-11 w-11 shrink-0 rounded-full ${s.saved.has(b.id) ? "text-primary" : "text-muted-foreground"}`}><Bookmark className="h-[18px] w-[18px]" fill={s.saved.has(b.id) ? "currentColor" : "none"} /></Button>
                <Button variant="ghost" className="h-12 min-w-0 flex-1 justify-start rounded-lg px-1 py-2 text-left" title={b.title}
                  onPointerDown={() => { longed.current = false; clearTimeout(pressT.current); pressT.current = window.setTimeout(() => { longed.current = true; openBeatMenu(b); }, 450); }}
                  onPointerMove={() => clearTimeout(pressT.current)} onPointerUp={() => clearTimeout(pressT.current)} onPointerLeave={() => clearTimeout(pressT.current)} onPointerCancel={() => clearTimeout(pressT.current)}
                  onContextMenu={(e) => { e.preventDefault(); openBeatMenu(b); }}
                  onClick={() => { if (longed.current || !isBeatHost) return; if (b.id !== beat.id) { beatPos.current = 0; applyBeat({ beat: b.id, playing: true }); } }}>
                  <span className="min-w-0 flex-1"><CallBeatTitle title={b.title} /><span className="block truncate text-[10px] text-foreground/70">{b.bpm} BPM · {b.producer}</span></span>
                </Button>
                {queueOpen && isBeatHost && <Button variant="ghost" size="icon" aria-label={`Remove ${b.title} from queue`} title="Remove from queue" onClick={() => setQueue(queue.filter((_, j) => j !== i))} className="h-11 w-11 shrink-0"><X className="h-4 w-4" /></Button>}
              </div>
              );
              const rows = (list: Beat[], k: string) => list.map((b, i) => <SwipeRow key={k + b.id + i} enabled={isBeatHost} onSwipe={() => addToQueue(b)}>{row(b, i, null)}</SwipeRow>);
              const head = (t: string) => <p className="sticky top-0 z-[1] bg-background/60 px-2 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-widest text-foreground/70 backdrop-blur-md">{t}</p>;
              return queueOpen
                ? <ReorderList items={library} keyOf={(b, i) => b.id + i} canDrag={isBeatHost} onMove={(from, to) => setQueue(moveItem(queue, from, to))} render={row} />
                : savedOnly || !explore ? rows(library, "l")
                : <>{head("Suggested Beats")}{rows(explore.suggested, "s")}{explore.categories.map((c) => <div key={c.genre}>{head(c.genre)}{rows(c.beats, c.genre)}</div>)}</>;
            })()}
            {!library.length && <p className="py-5 text-center text-xs text-foreground/70">{queueOpen ? "The queue is empty." : "No beats available."}</p>}
          </div>
      </section>
      {menu && (
        <div className="absolute inset-0 z-30 flex items-end justify-center px-3 pb-[calc(env(safe-area-inset-bottom)+6rem)]" onClick={() => setMenu(null)}>
          <div role="menu" aria-label={`Actions for ${menu.title}`} onClick={(e) => e.stopPropagation()} className="call-glass call-panel-enter w-full max-w-[17rem] overflow-hidden rounded-2xl p-1">
            <p className="truncate px-3 py-2 text-xs text-foreground/70">{menu.title}</p>
            {([
              ["Play Next", isBeatHost, () => setQueue([menu.id, ...queue.filter((id) => id !== menu.id)])],
              ["Add to Queue", isBeatHost, () => { if (queue.includes(menu.id)) { s.toast("Already in the queue"); return; } setQueue([...queue, menu.id]); }],
              ["View Beat", true, () => s.push({ k: "beat", id: menu.id })],
              [s.saved.has(menu.id) ? "Remove from Saved" : "Save Beat", true, () => s.toggleSave(menu)],
            ] as [string, boolean, () => void][]).map(([label, ok, fn]) => (
              <Button variant="ghost" role="menuitem" key={label} disabled={!ok} onClick={() => { fn(); setMenu(null); }} className="h-11 w-full justify-start rounded-lg text-sm">{label === "Save Beat" ? <Bookmark /> : null}{label}</Button>
            ))}
            {!isBeatHost && cfg.room && <Button variant="ghost" disabled={reqPending} onClick={() => { setMenu(null); requestControl(); }} className="w-full justify-start rounded-lg text-xs"><Hand />{reqPending ? "Request sent…" : "Request Beat Control"}</Button>}
          </div>
        </div>
      )}
      {qPick && <BeatPicker desk={desk} current={beat.id} title="Add to queue" onClose={() => setQPick(false)} onPick={(nb) => { setQPick(false); if (!isBeatHost) return; if (queue.includes(nb.id)) { s.toast("Already in the queue"); return; } setQueue([...queue, nb.id]); s.toast(`${nb.title} added to queue`); }} />}
      {inviteOpen && (
        <Sheet onClose={() => setInviteOpen(false)}>
          <h2 className="font-display text-xl font-bold">Add to this Beat Room</h2>
          <p className="mt-1 text-xs text-muted-foreground">The call keeps going while they join.</p>
          <div className="mt-3 max-h-[50vh] overflow-y-auto">
            {inviteable.length ? inviteable.map((b) => (
              <div key={b.name} className="flex items-center gap-3 py-2">
                <Avatar name={b.name} photo={s.real(b.name)?.profile.avatar_url ?? null} size={40} />
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{b.name}</p><p className="text-[11px] text-muted-foreground">{b.online ? "Online" : "Offline · push"}</p></div>
                {(() => { const w = inviteWait(b.name); return (
                  <button disabled={w > 0} onClick={() => void inviteMore(b.name)} className="press rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:bg-surface-2 disabled:text-muted-foreground">{w > 0 ? `Waiting… ${w}s` : w === 0 ? "Invite again" : "Invite"}</button>
                ); })()}
              </div>
            )) : <p className="py-6 text-center text-sm text-muted-foreground">No other Buddies to invite.</p>}
          </div>
        </Sheet>
      )}
      {picker && <BeatPicker desk={desk} current={beat.id} onClose={() => setPicker(false)} onPick={(nb) => { setPicker(false); if (nb.id !== beat.id) { beatPos.current = 0; applyBeat({ beat: nb.id, playing: true }); } }} />}
      {beatReq && (
        <Modal onClose={() => { rtc.sendCtl({ t: "beat-no", to: beatReq ?? undefined }); setBeatReq(null); }}>
          <h2 className="text-center font-display text-2xl font-bold">@{beatReq} wants beat control</h2>
          <div className="mt-5 flex gap-2">
            <button onClick={() => { rtc.sendCtl({ t: "beat-no", to: beatReq ?? undefined }); setBeatReq(null); }} className="press flex-1 rounded-full bg-surface-2 py-3.5 font-semibold">Decline</button>
            <button onClick={() => { applyBeat({ host: beatReq }); setBeatReq(null); }} className="press flex-1 rounded-full bg-primary py-3.5 font-semibold">Accept</button>
          </div>
        </Modal>
      )}
      {askFrom && (
        <Modal onClose={() => { rtc.sendCtl({ t: "rec-no" }); setAskFrom(null); }}>
          <h2 className="text-center font-display text-2xl font-bold">@{askFrom} wants to record</h2>
          <p className="mt-2 text-center text-sm text-muted-foreground">Your voice, their voice and the beat will be saved as audio on their account.</p>
          <div className="mt-5 flex gap-2">
            <button onClick={() => { rtc.sendCtl({ t: "rec-no" }); setAskFrom(null); }} className="press flex-1 rounded-full bg-surface-2 py-3.5 font-semibold">Decline</button>
            <button onClick={() => { rtc.sendCtl({ t: "rec-ok" }); setAskFrom(null); }} className="press flex-1 rounded-full bg-primary py-3.5 font-semibold">Allow</button>
          </div>
        </Modal>
      )}
      {exit && (
        <Modal onClose={() => setExit(false)}>
          <h2 className="text-center font-display text-2xl font-bold">Do you want to leave the Beat Room?</h2>
          <p className="mt-2 text-center text-sm text-muted-foreground">The session will be ended for you.</p>
          <div className="mt-5 flex gap-2">
            <button onClick={() => setExit(false)} className="press flex-1 rounded-full bg-surface-2 py-3.5 font-semibold">Stay</button>
            <button disabled={rec === "saving"} onClick={() => void end()} className="press flex-1 rounded-full bg-primary py-3.5 font-semibold disabled:opacity-50">{rec === "saving" ? "Finishing recording…" : "Leave"}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export const RemoteAudio = memo(function RemoteAudio({ stream }: { stream: MediaStream }) {
  const r = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const a = r.current; if (!a) return;
    a.srcObject = stream; a.muted = false; a.volume = 1;
    const kick = () => { void a.play().catch(() => {}); };
    kick();
    // Phones may block autoplay: retry on the next tap, and when the track starts flowing
    document.addEventListener("pointerdown", kick);
    stream.getAudioTracks().forEach((t) => t.addEventListener("unmute", kick));
    return () => { document.removeEventListener("pointerdown", kick); stream.getAudioTracks().forEach((t) => t.removeEventListener("unmute", kick)); };
  }, [stream]);
  return <audio ref={r} autoPlay playsInline className="hidden" />;
});

export const VideoEl = memo(function VideoEl({ stream, pip }: { stream: MediaStream; pip?: boolean }) {
  const r = useRef<HTMLVideoElement>(null);
  useEffect(() => { const v = r.current; if (!v) return; if (v.srcObject !== stream) v.srcObject = stream; void v.play().catch(() => {}); }, [stream]);
  useEffect(() => {
    const v = r.current; if (!v || !pip) return;
    // System Picture-in-Picture: Safari auto-PiP when the app goes to background; Chrome's media-session PiP action
    (v as HTMLVideoElement & { autoPictureInPicture?: boolean }).autoPictureInPicture = true;
    v.setAttribute("autopictureinpicture", "");
    const ms = typeof navigator !== "undefined" ? navigator.mediaSession : undefined;
    try { ms?.setActionHandler("enterpictureinpicture" as MediaSessionAction, () => { void v.requestPictureInPicture?.().catch(() => {}); }); } catch { /* unsupported */ }
    return () => { try { ms?.setActionHandler("enterpictureinpicture" as MediaSessionAction, null); } catch { /* unsupported */ } };
  }, [pip]);
  return <video ref={r} data-call-main={pip ? "" : undefined} autoPlay playsInline muted className="pointer-events-none absolute inset-0 h-full w-full object-cover" />;
});

function Ctl({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <button onClick={onClick} aria-label={label} className={`press grid h-14 w-14 place-items-center rounded-full transition ${on ? "bg-foreground text-background" : "bg-surface-2"}`}>{children}</button>
      <span className="text-[11px] text-muted-foreground">{label}</span>
    </div>
  );
}

/** My small floating preview: drag it, it snaps to the nearest corner; tap swaps views. */
function Pip({ onTap, children, extra }: { onTap: () => void; children: React.ReactNode; extra?: React.ReactNode }) {
  const [corner, setCorner] = useState<{ r: boolean; b: boolean }>({ r: true, b: false });
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const pos = corner.b ? "bottom-[calc(max(0.9rem,env(safe-area-inset-bottom))+8.5rem)]" : "top-[max(0.75rem,calc(env(safe-area-inset-top)+0.5rem))]";
  return (
    <div role="group" aria-label="My camera preview"
      onPointerDown={(e) => { dragged.current = false; start.current = { x: e.clientX, y: e.clientY, moved: false }; }}
      onPointerMove={(e) => { const st = start.current; if (!st) return; const dx = e.clientX - st.x, dy = e.clientY - st.y; if (Math.abs(dx) + Math.abs(dy) > 8) { st.moved = true; e.currentTarget.setPointerCapture(e.pointerId); } if (st.moved) setDrag({ x: dx, y: dy }); }}
      onPointerUp={(e) => { const st = start.current; dragged.current = !!st?.moved; start.current = null; setDrag(null); if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); if (!st?.moved) return; setCorner({ r: e.clientX > window.innerWidth / 2, b: e.clientY > window.innerHeight / 2 }); }}
      onPointerCancel={() => { start.current = null; setDrag(null); }}
      style={drag ? { transform: `translate(${drag.x}px, ${drag.y}px)`, transition: "none" } : undefined}
      className={`absolute z-10 aspect-[3/4] w-24 touch-none overflow-hidden rounded-2xl border border-foreground/15 bg-surface shadow-sm transition-transform duration-150 ease-out sm:w-28 lg:w-40 ${corner.r ? "right-3" : "left-3"} ${pos}`}>
      {children}
      <Button variant="ghost" aria-label="Swap video" title="Swap video" onClick={(e) => { e.stopPropagation(); if (!dragged.current) onTap(); }} className="absolute inset-0 h-full w-full rounded-none p-0" />
      {extra}
    </div>
  );
}

export function EndScreen({ sum }: { sum: Summary }) {
  return <SessionEnd sum={sum} />;
}

/** Beat choice inside a room: the user's real Saved beats or the whole catalog, with search. */
function BeatPicker({ desk, current, onPick, onClose, title = "Choose the next beat" }: { desk: boolean; current: string; title?: string; onPick: (b: Beat) => void; onClose: () => void }) {
  const s = useStore();
  const [tab, setTab] = useState<"saved" | "explore">(s.saved.size ? "saved" : "explore");
  const [q, setQ] = useState("");
  const base = tab === "saved" ? BEATS.filter((b) => s.saved.has(b.id)) : BEATS;
  const t = q.trim().toLowerCase();
  const list = t ? base.filter((b) => [b.title, b.producer, b.genre].some((x) => x.toLowerCase().includes(t))) : base;
  const body = (
    <div className="flex max-h-[70vh] flex-col">
      <p className="font-display text-xl font-bold">{title}</p>
      <div className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-surface-2 p-1 text-sm font-semibold">
        {(["saved", "explore"] as const).map((k) => <button key={k} onClick={() => setTab(k)} className={`press rounded-full py-2 ${tab === k ? "bg-foreground text-background" : "text-muted-foreground"}`}>{k === "saved" ? "Saved" : "Explore"}</button>)}
      </div>
      <div className="relative mt-3"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search beats" className="w-full rounded-full bg-surface-2 py-2.5 pl-9 pr-4 text-sm outline-none" /></div>
      <div className="no-scrollbar mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto">
        {list.length ? list.map((b) => <BeatRowSelect key={b.id} b={b} on={b.id === current} onClick={() => onPick(b)} />)
          : <p className="py-6 text-center text-sm text-muted-foreground">{tab === "saved" && !t ? "No saved beats yet. Try Explore." : "No beats found."}</p>}
      </div>
    </div>
  );
  return desk ? <Modal onClose={onClose}>{body}</Modal> : <Sheet onClose={onClose}>{body}</Sheet>;
}

function BeatRowSelect({ b, on, onClick }: { b: Beat; on: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`press flex w-full items-center gap-3 rounded-2xl p-2 text-left ${on ? "bg-primary/10" : "hover:bg-surface-2"}`}>
      <Cover index={beatIdx(b)} title={b.title} src={b.cover ?? null} size={44} rounded="rounded-lg" />
      <div className="min-w-0 flex-1"><p className="truncate font-display text-sm font-bold">{b.title}</p><p className="truncate text-xs text-muted-foreground">{b.producer} · {b.bpm} BPM · {b.genre} · {b.duration}{isDbBeat(b) ? "" : " · demo"}</p></div>
      {on && <Check className="h-4 w-4 shrink-0 text-primary" />}
    </button>
  );
}

/** Word over the call video: every 4 bars of the shared beat, the same word for every participant; its position is local. */
const CallWord = memo(function CallWord({ beatId, bpm, seconds, onWord }: { beatId: string; bpm: number; seconds: () => number; onWord?: (word: string) => void }) {
  const group = useTickedValue(() => wordGroupAt(seconds(), bpm));
  const word = callWord(beatId, group);
  useEffect(() => { onWord?.(word); }, [word, onWord]);
  return <WordPrompt word={word} anchor="video" />;
});
