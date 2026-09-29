import { useEffect, useMemo, useRef, useState } from "react";
import { Users, Shuffle, X, Search, Mic, MicOff, Video, VideoOff, Music2, LogOut, Headphones, ShieldCheck, Check, UserPlus, Play, Pause, Volume2, Globe, Lock } from "lucide-react";
import { ROOM_BEATS, fmt, turnSecs, durSecs } from "./data";
import { useStore, type SessionCfg, type Summary } from "./store";
import { Logo, Avatar, Wave, Screen, Sheet, Modal, Toggle, CheckBox, Cover, beatIdx, ProgressRing, Silhouette, useIsDesktop, Stars } from "./ui";

const LS = { perm: "br_perm_ok" };
const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

export function RoomChooser() {
  const s = useStore();
  const random = () => s.push({ k: "preflight", cfg: { mode: "random", beat: ROOM_BEATS[1]!, bars: 16, turnOn: true, invited: [], participants: [s.me.name, "Simon17"] } });
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-background px-5 pb-32 safe-top animate-fade-up md:px-[max(2rem,calc((100%-56rem)/2))] lg:pb-16">
      <button onClick={s.pop} aria-label="Chiudi" className="press mt-2 grid h-10 w-10 place-items-center rounded-full bg-surface"><X className="h-5 w-5" /></button>
      <h1 className="mt-6 font-display text-3xl font-bold leading-tight tracking-tight">Con chi vuoi fare freestyle?</h1>
      <p className="mt-2 text-muted-foreground">Scegli come iniziare la tua Beat Room</p>
      <div className="mt-8 grid flex-1 grid-rows-2 gap-4 md:max-h-[440px] md:grid-cols-2 md:grid-rows-1">
        {[
          { I: Users, t: "Buddy", d: "Freestyle con i tuoi amici.", on: () => s.push({ k: "buddies" }), red: false },
          { I: Shuffle, t: "Random", d: "Trova subito un freestyler.", on: random, red: true },
        ].map(({ I, t, d, on, red }) => (
          <button key={t} onClick={on} className={`press relative flex flex-col justify-end overflow-hidden rounded-3xl border p-5 text-left ${red ? "border-primary/60" : "border-border"}`}
            style={{ background: red ? "radial-gradient(circle at 100% 0%, color-mix(in oklab, var(--primary) 70%, transparent), var(--surface) 65%)" : "radial-gradient(circle at 100% 0%, color-mix(in oklab, var(--purple) 35%, transparent), var(--surface) 60%)" }}>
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

export function BuddiesScreen() {
  const s = useStore();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [sheet, setSheet] = useState(false);
  const [beat, setBeat] = useState(ROOM_BEATS[0]!);
  const [bars, setBars] = useState<4 | 8 | 16>(16);
  const [turnOn, setTurnOn] = useState(true);
  const online = s.buddies.filter((b) => b.online);
  const list = [...online, ...s.buddies.filter((b) => !b.online)].filter((b) => b.name.toLowerCase().includes(q.toLowerCase()));
  const toggle = (n: string) => setSel((x) => { const y = new Set(x); if (y.has(n)) y.delete(n); else y.add(n); return y; });
  const allOn = s.buddies.length > 0 && s.buddies.every((b) => sel.has(b.name));
  const start = () => {
    const invited = [...sel];
    s.push({ k: "preflight", cfg: { mode: "buddy", beat, bars, turnOn, invited, participants: [s.me.name] } });
  };
  return (
    <Screen title="I miei Buddy" onBack={s.pop} sub={`${online.length} online ora · Buddy = vi seguite a vicenda`}>
      <div className="mx-5 mt-3 flex items-center gap-2 rounded-2xl bg-surface px-4 py-3">
        <Search className="h-5 w-5 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca Buddy" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
      </div>
      <div className="px-5 pb-40 pt-2 md:grid md:grid-cols-2 md:gap-x-8">
        {list.map((b) => (
          <button key={b.name} onClick={() => toggle(b.name)} className="flex w-full min-w-0 items-center gap-3 py-2.5 text-left">
            <div className="relative"><Avatar name={b.name} />{b.online && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-background bg-primary" />}</div>
            <div className="min-w-0 flex-1"><p className="truncate font-semibold">{b.name}</p><p className={`text-xs ${b.online ? "text-purple-light" : "text-muted-foreground"}`}>{b.online ? "Online" : "Offline"}</p></div>
            <CheckBox on={sel.has(b.name)} />
          </button>
        ))}
        {list.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Nessun Buddy trovato</p>}
      </div>
      <div className="absolute inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 pt-3 backdrop-blur safe-bottom">
        <p className="pb-2 text-center text-xs text-muted-foreground">{sel.size ? `${sel.size} ${sel.size === 1 ? "persona selezionata" : "persone selezionate"}` : "Seleziona uno o più Buddy (anche offline)"}</p>
        <div className="mx-auto flex max-w-xl gap-3">
          <button onClick={() => setSel(allOn ? new Set() : new Set(s.buddies.map((b) => b.name)))} className="press flex-1 rounded-full bg-surface py-3.5 font-semibold">{allOn ? "Deseleziona" : "Seleziona tutti"}</button>
          <button disabled={!sel.size} onClick={() => setSheet(true)} className={`press flex-1 rounded-full py-3.5 font-semibold transition ${sel.size ? "bg-primary text-primary-foreground" : "bg-surface-2 text-muted-foreground"}`}>Invita{sel.size ? ` (${sel.size})` : ""}</button>
        </div>
      </div>
      {sheet && (
        <Sheet onClose={() => setSheet(false)} title="Prepara la Beat Room">
          <div className="flex items-center gap-3"><div className="flex -space-x-2">{[...sel].slice(0, 6).map((n) => <Avatar key={n} name={n} size={28} />)}</div><span className="text-xs text-muted-foreground">{sel.size} {sel.size === 1 ? "invito" : "inviti"}</span></div>
          <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Beat</p>
          <div className="grid grid-cols-2 gap-2">
            {ROOM_BEATS.slice(0, 6).map((b) => (
              <button key={b.id} onClick={() => setBeat(b)} className={`press flex items-center gap-2 rounded-xl border p-2 text-left ${beat.id === b.id ? "border-purple bg-purple/15" : "border-border"}`}>
                <Cover index={beatIdx(b)} title={b.title} size={36} rounded="rounded-lg" />
                <div className="min-w-0"><p className="truncate text-sm font-bold">{b.title}</p><p className="text-[11px] text-muted-foreground">{b.bpm} BPM</p></div>
              </button>
            ))}
          </div>
          <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Durata turno</p>
          <div className="grid grid-cols-3 gap-2">
            {([4, 8, 16] as const).map((n) => (
              <button key={n} onClick={() => setBars(n)} className={`press rounded-xl border py-2.5 text-center ${bars === n ? "border-purple bg-purple/15" : "border-border"}`}>
                <p className="font-display font-bold">{n} battute</p><p className="text-[11px] text-muted-foreground">≈ {turnSecs(n, beat.bpm)} s</p>
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-surface-2 p-4">
            <div className="flex-1"><p className="font-semibold">Mostra indicatore del turno</p><p className="text-xs text-muted-foreground">Alterna automaticamente il turno durante il freestyle.</p></div>
            <Toggle on={turnOn} onChange={setTurnOn} />
          </div>
          <button onClick={start} className="press glow-red mt-5 w-full rounded-full bg-primary py-4 font-display text-lg font-bold text-primary-foreground">Inizia</button>
        </Sheet>
      )}
    </Screen>
  );
}

/** Permessi (solo prima volta) + avviso cuffie, poi prosegue */
export function Preflight({ cfg }: { cfg: SessionCfg }) {
  const s = useStore();
  const [step, setStep] = useState<"perm" | "denied" | "hp" | null>(null);
  const next = () => s.replace(cfg.mode === "random" ? { k: "random", cfg } : { k: "waiting", cfg });
  const afterPerm = () => setStep("hp");
  useEffect(() => { if (lsGet(LS.perm)) afterPerm(); else setStep("perm"); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ask = async () => {
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      st.getTracks().forEach((t) => t.stop());
      lsSet(LS.perm, "1");
      afterPerm();
    } catch { setStep("denied"); }
  };
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-background px-6 safe-top md:px-[max(1.5rem,calc((100%-30rem)/2))]">
      <button onClick={s.pop} aria-label="Chiudi" className="press mt-2 grid h-10 w-10 place-items-center rounded-full bg-surface"><X className="h-5 w-5" /></button>
      {(step === "perm" || step === "denied") && (
        <div className="flex flex-1 flex-col justify-center gap-5 pb-16 animate-fade-up">
          <div className="grid h-16 w-16 place-items-center rounded-2xl bg-purple/20 text-purple-light"><ShieldCheck className="h-8 w-8" /></div>
          <h1 className="font-display text-3xl font-bold leading-tight">Microfono e fotocamera</h1>
          <p className="text-muted-foreground">Beat Room usa il <b className="text-foreground">microfono</b> per far sentire le tue barre e la <b className="text-foreground">fotocamera</b> per la modalità video. Puoi spegnerli in ogni momento durante la sessione.</p>
          {step === "denied" && (
            <div className="rounded-2xl border border-primary/50 bg-primary/10 p-4 text-sm">
              <p className="font-semibold">Permesso negato</p>
              <p className="mt-1 text-muted-foreground">Per riattivarlo: su iPhone vai in Impostazioni › Safari › Fotocamera e Microfono › Consenti. Da browser, tocca l’icona accanto all’indirizzo e consenti l’accesso.</p>
            </div>
          )}
          <button onClick={ask} className="press glow-red mt-2 w-full rounded-full bg-primary py-4 font-display text-lg font-bold">{step === "denied" ? "Riprova" : "Consenti"}</button>
          {step === "denied" && <button onClick={() => { lsSet(LS.perm, "1"); afterPerm(); }} className="press w-full rounded-full bg-surface py-3.5 font-semibold">Continua comunque</button>}
        </div>
      )}
      {step === "hp" && (
        <Modal onClose={() => {}}>
          <div className="text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-purple/20 text-purple-light"><Headphones className="h-7 w-7" /></div>
            <h2 className="mt-3 font-display text-2xl font-bold">Usa le cuffie</h2>
            <p className="mt-2 text-sm text-muted-foreground">Senza cuffie, il microfono può riprendere il beat e gli altri potrebbero sentirlo doppio.</p>
            <button onClick={next} className="press mt-4 w-full rounded-full bg-primary py-3.5 font-semibold">Ho le cuffie</button>
          </div>
        </Modal>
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

export function RandomScreen({ cfg }: { cfg: SessionCfg }) {
  const s = useStore();
  const [found, setFound] = useState(false);
  useEffect(() => {
    const a = window.setTimeout(() => { setFound(true); s.toast("Freestyler trovato"); }, 2200);
    const b = window.setTimeout(() => s.replace({ k: "call", cfg }), 4000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center bg-background px-6 safe-top animate-fade-up md:px-[max(1.5rem,calc((100%-30rem)/2))]">
      <div className="mt-2 flex w-full items-center justify-between">
        <button onClick={s.pop} aria-label="Annulla" className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><X className="h-5 w-5" /></button>
        <span className="font-display font-bold">Beat Room Random</span><span className="w-10" />
      </div>
      {!found ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-10"><LoaderLogo /><p className="text-lg">Ricerca di un freestyler…</p><span className="font-display text-sm tabular-nums text-muted-foreground">00:00</span></div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 animate-fade-up">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">Freestyler trovato</p>
          <div className="animate-pulse-ring rounded-full"><Avatar name="Simon17" size={128} active /></div>
          <p className="font-display text-3xl font-bold">Simon17</p>
          <div className="flex gap-2 text-xs">{["Old School", `${cfg.beat.bpm} BPM`, "Livello intermedio"].map((t) => <span key={t} className="rounded-full bg-purple/20 px-3 py-1.5 text-purple-light">{t}</span>)}</div>
          <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><Wave playing bars={4} tall={12} />Entrata nella Beat Room…</p>
        </div>
      )}
    </div>
  );
}

export function WaitingScreen({ cfg }: { cfg: SessionCfg }) {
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
  const label = { sent: "Invito inviato", seen: "In attesa", in: "Entrato", no: "Non entrato" } as const;
  const order = [chosen, ...cfg.invited.filter((n) => n !== chosen)];
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center overflow-x-hidden bg-background px-6 safe-top animate-fade-up md:px-[max(1.5rem,calc((100%-30rem)/2))]">
      <div className="mt-2 flex w-full"><button onClick={s.pop} aria-label="Annulla" className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><X className="h-5 w-5" /></button></div>
      <div className="mt-6 scale-75"><LoaderLogo /></div>
      <p className="font-display text-2xl font-bold">{joined ? `${chosen} è entrato` : "Inviti inviati…"}</p>
      <p className="text-sm text-muted-foreground">{joined ? 1 : 0}/{cfg.invited.length} entrati · {cfg.invited.length} {cfg.invited.length === 1 ? "invito" : "inviti"}</p>
      <div className="no-scrollbar mt-5 w-full flex-1 space-y-2 overflow-y-auto">
        {order.map((n) => { const v = st[n] ?? "sent"; const ok = v === "in"; const off = !s.buddies.find((b) => b.name === n)?.online; return (
          <div key={n} className={`flex min-w-0 items-center gap-3 rounded-2xl border p-3 transition-all duration-500 ${ok ? "border-purple/60 bg-purple/10" : "border-border bg-surface"}`}>
            <Avatar name={n} size={38} /><span className="min-w-0 flex-1 truncate font-semibold">{n}{off && <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">offline</span>}</span>
            <span className={`flex shrink-0 items-center gap-1 text-xs font-semibold ${ok ? "text-purple-light" : "text-muted-foreground"}`}>{ok ? <><Check className="h-3.5 w-3.5" />Entrato</> : <>{v === "seen" && <Wave playing bars={3} tall={10} color="bg-muted-foreground" />}{joined && n !== chosen ? "Non entrato" : label[v]}</>}</span>
          </div>); })}
      </div>
      <div className="w-full pt-3 safe-bottom">
        <button disabled={!joined} onClick={go} className={`press w-full rounded-full py-4 font-display text-lg font-bold ${joined ? "bg-primary glow-red" : "bg-surface-2 text-muted-foreground"}`}>Inizia ora</button>
      </div>
    </div>
  );
}

export function CallScreen({ cfg }: { cfg: SessionCfg }) {
  const s = useStore();
  const ps = cfg.participants;
  const barMs = 240000 / cfg.beat.bpm;
  const turnMs = barMs * cfg.bars;
  const [secs, setSecs] = useState(0);
  const [muted, setMuted] = useState(false);
  const [video, setVideo] = useState(false);
  const [beatOn, setBeatOn] = useState(true);
  const [panel, setPanel] = useState(false);
  const [exit, setExit] = useState(false);
  const [vol, setVol] = useState(70);
  const [turn, setTurn] = useState({ idx: 0, el: 0, count: 1, per: { [ps[0]!]: 1 } as Record<string, number> });
  const beatPos = useRef(0);
  const [, force] = useState(0);
  useEffect(() => { s.setPlaying(false); const i = setInterval(() => setSecs((x) => x + 1), 1000); return () => clearInterval(i); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!beatOn) return;
    const i = setInterval(() => {
      beatPos.current += 0.1; force((x) => x + 1);
      if (!cfg.turnOn) return;
      setTurn((t) => {
        const el = t.el + 100;
        if (el < turnMs) return { ...t, el };
        const idx = (t.idx + 1) % ps.length, n = ps[idx]!;
        return { idx, el: 0, count: t.count + 1, per: { ...t.per, [n]: (t.per[n] ?? 0) + 1 } };
      });
    }, 100);
    return () => clearInterval(i);
  }, [beatOn, cfg.turnOn, turnMs, ps]);
  const bar = Math.min(cfg.bars, Math.floor(turn.el / barMs) + 1);
  const activeName = ps[turn.idx]!;
  const mine = cfg.turnOn && turn.idx === 0;
  const end = () => { const sum: Summary = { cfg, secs, turns: cfg.turnOn ? turn.count : 0, perUser: turn.per }; s.replace({ k: "end", sum }); };
  const n = ps.length;
  const cols = n <= 2 ? "grid-cols-1" : "grid-cols-2";
  const avSize = n <= 2 ? 120 : n <= 4 ? 96 : 78;
  const beatDur = durSecs(cfg.beat.duration);
  const desk = useIsDesktop();
  const [side, setSide] = useState(true);
  const tileW = n <= 2 ? "w-[calc(50%-0.5rem)] max-w-md" : n === 4 ? "w-[calc(50%-0.5rem)] max-w-sm" : "w-[calc(33.333%-0.7rem)] max-w-xs";
  const beatPanel = (
    <>
      <div className="flex items-center gap-4">
        <Cover index={beatIdx(cfg.beat)} title={cfg.beat.title} size={desk ? 64 : 84} rounded="rounded-2xl" />
        <div className="min-w-0"><p className="truncate font-display text-xl font-bold">{cfg.beat.title}</p><p className="text-sm text-muted-foreground">{cfg.beat.producer}</p><span className="mt-1 inline-block rounded-full bg-purple/20 px-2 py-0.5 text-[11px] font-semibold text-purple-light">{cfg.beat.bpm} BPM · {cfg.beat.genre}</span></div>
      </div>
      <div className="mt-5 h-1 rounded-full bg-surface-2"><div className="h-full rounded-full bg-primary" style={{ width: `${((beatPos.current % beatDur) / beatDur) * 100}%` }} /></div>
      <div className="mt-1 flex justify-between text-xs tabular-nums text-muted-foreground"><span>{fmt(beatPos.current % beatDur)}</span><span>{cfg.beat.duration}</span></div>
      <div className="mt-4 flex justify-center"><button onClick={() => setBeatOn((b) => !b)} className="press grid h-14 w-14 place-items-center rounded-full bg-foreground text-background">{beatOn ? <Pause className="h-6 w-6" fill="currentColor" /> : <Play className="h-6 w-6 translate-x-0.5" fill="currentColor" />}</button></div>
      <p className="mt-2 text-center text-xs text-muted-foreground">{beatOn ? "Mettendo in pausa si ferma anche il turno" : "Turno in pausa"}</p>
      <div className="mt-4 flex items-center gap-3"><Volume2 className="h-5 w-5 text-muted-foreground" /><input type="range" value={vol} onChange={(e) => setVol(Number(e.target.value))} className="flex-1 accent-[var(--purple)]" /><span className="w-8 text-right text-xs tabular-nums">{vol}</span></div>
    </>
  );

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-background safe-top lg:flex-row lg:pt-0">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:px-8 lg:py-5">
      <div className="flex items-center justify-between px-5 py-2 lg:px-0">
        <div className="flex items-center gap-2"><Logo className="h-7 w-7" /><span className="font-display font-bold">Beat Room</span></div>
        <span className="flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-sm tabular-nums"><span className="h-2 w-2 rounded-full bg-primary" />{fmt(secs)}</span>
      </div>
      {cfg.turnOn && (
        <div className="flex flex-col items-center gap-1">
          <span className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition-colors ${mine ? "bg-primary" : "bg-purple"}`}>
            <span className="h-2 w-2 animate-pulse rounded-full bg-foreground" />{mine ? "È il tuo turno" : `Turno di ${activeName}`}
          </span>
          <span className={`text-xs font-semibold tabular-nums ${bar === cfg.bars ? "text-primary" : "text-muted-foreground"}`}>{!beatOn ? "In pausa" : bar === cfg.bars ? "Cambio turno…" : `Battuta ${bar}/${cfg.bars}`}</span>
        </div>
      )}

      <div className={`grid flex-1 content-center gap-3 px-4 py-3 lg:hidden ${cols}`}>
        {ps.map((p, i) => {
          const active = cfg.turnOn && i === turn.idx;
          const color = i === 0 ? "var(--primary)" : "var(--purple)";
          const span = n > 2 && n % 2 === 1 && i === n - 1 ? "col-span-2" : "";
          const label = i === 0 ? (muted ? "Tu · muto" : "Tu") : p;
          if (video) return (
            <div key={p} className={`relative overflow-hidden rounded-3xl border-2 ${span} ${active ? (i === 0 ? "border-primary" : "border-purple") : "border-border"}`} style={{ minHeight: n <= 2 ? 200 : n <= 4 ? 170 : 130 }}>
              <Silhouette />
              <span className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full bg-background/70 px-2.5 py-1 text-xs font-semibold backdrop-blur">{label}{active && <Wave playing bars={4} tall={10} color={i === 0 ? "bg-primary" : "bg-purple-light"} />}</span>
              {active && <div className="absolute inset-x-0 top-0 h-1 bg-surface-2"><div className="h-full" style={{ width: `${(turn.el / turnMs) * 100}%`, background: color }} /></div>}
            </div>
          );
          return (
            <div key={p} className={`flex flex-col items-center gap-2 ${span}`}>
              {active ? <ProgressRing size={avSize + 16} progress={turn.el / turnMs} color={color}><Avatar name={p} photo={i === 0 ? s.me.photo : null} size={avSize} /></ProgressRing>
                : <div className="grid place-items-center" style={{ width: avSize + 16, height: avSize + 16 }}><Avatar name={p} photo={i === 0 ? s.me.photo : null} size={avSize} className="opacity-70" /></div>}
              <span className="flex h-5 items-center gap-2 font-display font-bold">{label}{active && <Wave playing={beatOn} bars={5} tall={14} color={i === 0 ? "bg-primary" : "bg-purple-light"} />}</span>
            </div>
          );
        })}
      </div>

      <div className="hidden min-h-0 flex-1 items-center justify-center py-4 lg:flex">
        <div className="flex w-full max-w-5xl flex-wrap content-center justify-center gap-4">
          {ps.map((p, i) => {
            const active = cfg.turnOn && i === turn.idx;
            const color = i === 0 ? "var(--primary)" : "var(--purple)";
            const label = i === 0 ? "Tu" : p;
            const micOff = i === 0 && muted;
            const tag = <span className="flex items-center gap-1.5 rounded-full bg-background/70 px-2.5 py-1 text-xs font-semibold backdrop-blur">{micOff ? <MicOff className="h-3.5 w-3.5 text-primary" /> : <Mic className="h-3.5 w-3.5 text-muted-foreground" />}{label}{active && <Wave playing={beatOn} bars={4} tall={10} color={i === 0 ? "bg-primary" : "bg-purple-light"} />}</span>;
            return video ? (
              <div key={p} className={`relative aspect-video overflow-hidden rounded-3xl border-2 ${tileW} ${active ? (i === 0 ? "border-primary" : "border-purple") : "border-border"}`}>
                <Silhouette />
                <div className="absolute bottom-2 left-2">{tag}</div>
                {active && <div className="absolute inset-x-0 top-0 h-1 bg-surface-2"><div className="h-full" style={{ width: `${(turn.el / turnMs) * 100}%`, background: color }} /></div>}
              </div>
            ) : (
              <div key={p} className={`flex flex-col items-center gap-3 rounded-3xl border bg-surface py-6 ${tileW} ${active ? (i === 0 ? "border-primary/60" : "border-purple/60") : "border-border"}`}>
                {active ? <ProgressRing size={112} progress={turn.el / turnMs} color={color}><Avatar name={p} photo={i === 0 ? s.me.photo : null} size={96} /></ProgressRing>
                  : <div className="grid h-28 w-28 place-items-center"><Avatar name={p} photo={i === 0 ? s.me.photo : null} size={96} className="opacity-70" /></div>}
                {tag}
              </div>
            );
          })}
        </div>
      </div>

      <button onClick={() => setPanel(true)} className="mx-4 mb-2 flex lg:hidden items-center gap-3 rounded-2xl border border-border bg-surface/90 p-2.5 text-left backdrop-blur">
        <Cover index={beatIdx(cfg.beat)} title={cfg.beat.title} size={40} rounded="rounded-lg" />
        <div className="min-w-0"><p className="font-display text-sm font-bold">{cfg.beat.title}</p><p className="text-xs text-muted-foreground">{cfg.beat.bpm} BPM</p></div>
        <Wave playing={beatOn} bars={14} className="flex-1 justify-center" />
      </button>
      <div className="flex items-start justify-around px-4 pt-1 safe-bottom lg:justify-center lg:gap-8 lg:pb-2">
        <Ctl on={muted} label="Microfono" onClick={() => setMuted((m) => !m)}>{muted ? <MicOff /> : <Mic />}</Ctl>
        <Ctl on={video} label="Video" onClick={() => setVideo((v) => !v)}>{video ? <Video /> : <VideoOff />}</Ctl>
        <Ctl on={desk ? side : panel} label="Beat" onClick={() => (desk ? setSide((x) => !x) : setPanel(true))}><Music2 /></Ctl>
        <div className="flex flex-col items-center gap-1"><button onClick={() => setExit(true)} aria-label="Esci" className="press glow-red grid h-14 w-14 place-items-center rounded-full bg-primary"><LogOut /></button><span className="text-[11px] text-muted-foreground">Esci</span></div>
      </div>

      </div>
      {side && (
        <aside className="hidden w-[320px] shrink-0 flex-col gap-4 overflow-y-auto border-l border-border bg-surface/40 p-5 lg:flex">
          <div className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Sessione</span><span className="flex items-center gap-1.5 text-sm font-semibold tabular-nums"><span className="h-2 w-2 rounded-full bg-primary" />{fmt(secs)}</span></div>
            {cfg.turnOn ? (<>
              <p className={`mt-3 font-display text-lg font-bold ${mine ? "text-primary" : "text-purple-light"}`}>{mine ? "È il tuo turno" : `Turno di ${activeName}`}</p>
              <p className="text-xs text-muted-foreground tabular-nums">{!beatOn ? "In pausa" : bar === cfg.bars ? "Cambio turno…" : `Battuta ${bar}/${cfg.bars}`} · Turno {turn.count}</p>
              <div className="mt-2 h-1 rounded-full bg-surface-2"><div className="h-full rounded-full" style={{ width: `${(turn.el / turnMs) * 100}%`, background: mine ? "var(--primary)" : "var(--purple)" }} /></div>
            </>) : <p className="mt-3 text-sm text-muted-foreground">Turni liberi</p>}
          </div>
          <div className="rounded-2xl border border-border bg-surface p-4">{beatPanel}</div>
          <div className="rounded-2xl border border-border bg-surface p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Partecipanti ({n})</p>
            {ps.map((p, i) => (
              <div key={p} className="flex items-center gap-3 py-1.5">
                <Avatar name={p} photo={i === 0 ? s.me.photo : null} size={30} active={cfg.turnOn && i === turn.idx} />
                <span className="flex-1 truncate text-sm font-semibold">{i === 0 ? "Tu" : p}</span>
                {i === 0 && muted ? <MicOff className="h-4 w-4 text-primary" /> : <Mic className="h-4 w-4 text-muted-foreground" />}
              </div>
            ))}
          </div>
        </aside>
      )}
      {panel && !desk && (
        <Sheet onClose={() => setPanel(false)}>{beatPanel}</Sheet>
      )}
      {exit && (
        <Modal onClose={() => setExit(false)}>
          <h2 className="text-center font-display text-2xl font-bold">Vuoi lasciare la Beat Room?</h2>
          <p className="mt-2 text-center text-sm text-muted-foreground">La sessione verrà chiusa per te.</p>
          <div className="mt-5 flex gap-2">
            <button onClick={() => setExit(false)} className="press flex-1 rounded-full bg-surface-2 py-3.5 font-semibold">Resta</button>
            <button onClick={end} className="press flex-1 rounded-full bg-primary py-3.5 font-semibold">Esci</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Ctl({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <button onClick={onClick} aria-label={label} className={`press grid h-14 w-14 place-items-center rounded-full transition ${on ? "bg-foreground text-background" : "bg-surface-2"}`}>{children}</button>
      <span className="text-[11px] text-muted-foreground">{label}</span>
    </div>
  );
}

export function EndScreen({ sum }: { sum: Summary }) {
  const s = useStore();
  const { cfg } = sum;
  const others = cfg.participants.slice(1);
  const other = others[0];
  const canAdd = cfg.mode === "random" && other && !s.buddies.some((b) => b.name === other);
  const [added, setAdded] = useState(false);
  const [rUser, setRUser] = useState(0);
  const [rBeat, setRBeat] = useState(0);
  const [saveSheet, setSaveSheet] = useState(false);
  const [title, setTitle] = useState("");
  const [vis, setVis] = useState<"public" | "private">("public");
  const [done, setDone] = useState<null | "saved" | "discarded">(null);
  const sessionId = useRef(`live${Date.now()}`).current;
  const br = s.beatRating(cfg.beat);
  const finish = (save: boolean) => {
    s.recordRatings({ sessionId, beat: cfg.beat, beatValue: rBeat, user: other, userValue: rUser });
    if (save) {
      s.addSession({ id: sessionId, title: title.trim() || "Freestyle senza titolo", participants: cfg.participants, beat: cfg.beat.id, secs: sum.secs, date: "Adesso", visibility: vis });
      s.toast(vis === "public" ? "Pubblicato nel profilo" : "Salvato come privato");
      setSaveSheet(false); setDone("saved");
    } else { s.toast(rUser || rBeat ? "Valutazioni salvate" : "Freestyle non salvato"); setDone("discarded"); }
  };
  const Row = ({ l, v }: { l: string; v: React.ReactNode }) => <div className="flex min-w-0 items-start justify-between gap-4 border-b border-border py-3 last:border-0"><span className="shrink-0 text-sm text-muted-foreground">{l}</span><span className="min-w-0 break-words text-right font-semibold">{v}</span></div>;
  const card = "mt-4 rounded-2xl border border-border bg-surface p-4";
  return (
    <div className="no-scrollbar absolute inset-0 z-20 flex flex-col overflow-y-auto overflow-x-hidden bg-background px-5 safe-top animate-fade-up md:px-[max(1.5rem,calc((100%-30rem)/2))]">
      <p className="mt-4 text-center text-xs font-semibold uppercase tracking-[0.3em] text-primary">Beat the distance</p>
      <h1 className="mt-2 text-center font-display text-3xl font-bold">Sessione terminata</h1>
      <div className="mt-4 flex justify-center -space-x-3">{cfg.participants.map((p, i) => <Avatar key={p} name={p} photo={i === 0 ? s.me.photo : null} size={60} active={i === 0} className="border-2 border-background" />)}</div>
      <div className="mt-4 rounded-2xl border border-border bg-surface px-4">
        <Row l="Durata" v={<span className="font-display text-xl tabular-nums">{fmt(sum.secs)}</span>} />
        <Row l="Beat" v={`${cfg.beat.title} — Prod. ${cfg.beat.producer.replace("@", "")}`} />
        <Row l={`Partecipanti (${cfg.participants.length})`} v={cfg.participants.join(", ")} />
        {cfg.turnOn && <Row l="Turni" v={<span className="text-sm">{sum.turns} · {cfg.participants.map((p) => `${p} ${sum.perUser[p] ?? 0}`).join(" · ")}</span>} />}
      </div>

      {other && (
        <div className={card}>
          <p className="font-display text-lg font-bold">Valuta il freestyler</p>
          <div className="mt-2 flex items-center gap-3"><Avatar name={other} size={36} /><span className="min-w-0 flex-1 truncate font-semibold">{other}</span></div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><Stars value={rUser} onChange={done ? undefined : setRUser} /><span className="font-display text-xl font-bold tabular-nums">{rUser ? `${rUser}/5` : "–/5"}</span></div>
        </div>
      )}
      <div className={card}>
        <p className="font-display text-lg font-bold">Valuta il beat</p>
        <div className="mt-2 flex min-w-0 items-center gap-3"><Cover index={beatIdx(cfg.beat)} title={cfg.beat.title} size={40} rounded="rounded-lg" />
          <div className="min-w-0 flex-1"><p className="truncate font-semibold">{cfg.beat.title}</p><p className="truncate text-xs text-muted-foreground">Prod. {cfg.beat.producer.replace("@", "")} · <span className="text-primary">★</span> {br.avg.toFixed(1)} · {br.count} valutazioni</p></div></div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><Stars value={rBeat} onChange={done ? undefined : setRBeat} /><span className="font-display text-xl font-bold tabular-nums">{rBeat ? `${rBeat}/5` : "–/5"}</span></div>
      </div>

      {canAdd && (
        <button disabled={added} onClick={() => { s.addBuddy(other!); setAdded(true); }} className={`press mt-4 flex items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold ${added ? "bg-purple/20 text-purple-light" : "bg-surface-2"}`}>
          {added ? <><Check className="h-4 w-4" />Buddy aggiunto</> : <><UserPlus className="h-4 w-4" />Aggiungi ai Buddy</>}
        </button>
      )}

      <div className="mt-auto space-y-3 pb-2 pt-6 safe-bottom">
        {!done ? (
          <>
            <p className="text-center font-display text-lg font-bold">Vuoi salvare questo freestyle?</p>
            <div className="flex gap-2">
              <button onClick={() => finish(false)} className="press flex-1 rounded-full bg-surface py-4 font-semibold">Non salvare</button>
              <button onClick={() => setSaveSheet(true)} className="press glow-red flex-1 rounded-full bg-primary py-4 font-display font-bold">Salva</button>
            </div>
          </>
        ) : (
          <>
            {done === "saved" && <button onClick={() => { s.reset(); s.goTab("profile", vis === "public" ? 0 : 1); }} className="press w-full rounded-full bg-surface-2 py-3.5 text-sm font-semibold">Vedi nel profilo ({vis === "public" ? "Pubblicazioni" : "Salvati · privato"})</button>}
            <button onClick={() => { s.reset(); s.push({ k: "room" }); }} className="press glow-red w-full rounded-full bg-primary py-4 font-display text-lg font-bold">Nuova Beat Room</button>
            <button onClick={() => { s.reset(); s.goTab("home"); }} className="press w-full rounded-full bg-surface py-4 font-semibold">Torna alla Home</button>
          </>
        )}
      </div>

      {saveSheet && (
        <Sheet onClose={() => setSaveSheet(false)} title="Salva freestyle">
          <label className="block"><span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Titolo</span>
            <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Dai un nome al tuo freestyle" className="mt-1 w-full rounded-2xl border border-transparent bg-surface-2 px-4 py-3 text-base outline-none focus:border-purple" /></label>
          <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Visibilità</p>
          <div className="grid grid-cols-2 gap-2">
            {([["public", "Pubblico", "Compare nelle Pubblicazioni", Globe], ["private", "Privato", "Solo per te, in Salvati", Lock]] as const).map(([k, l, d, I]) => (
              <button key={k} onClick={() => setVis(k)} className={`press rounded-2xl border p-3 text-left ${vis === k ? "border-purple bg-purple/15" : "border-border"}`}>
                <I className="h-5 w-5" /><p className="mt-1 font-semibold">{l}</p><p className="text-[11px] text-muted-foreground">{d}</p>
              </button>
            ))}
          </div>
          <button onClick={() => finish(true)} className="press glow-red mt-5 w-full rounded-full bg-primary py-4 font-display text-lg font-bold">Conferma</button>
        </Sheet>
      )}
    </div>
  );
}

function Ctl({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <button onClick={onClick} aria-label={label} className={`press grid h-14 w-14 place-items-center rounded-full transition ${on ? "bg-foreground text-background" : "bg-surface-2"}`}>{children}</button>
      <span className="text-[11px] text-muted-foreground">{label}</span>
    </div>
  );
}

export function EndScreen({ sum }: { sum: Summary }) {
  const s = useStore();
  const { cfg } = sum;
  const others = cfg.participants.slice(1);
  const other = others[0];
  const canAdd = cfg.mode === "random" && other && !s.buddies.some((b) => b.name === other);
  const [added, setAdded] = useState(false);
  const logged = useRef(false);
  useEffect(() => {
    if (logged.current) return; logged.current = true;
    s.addSession({ id: `live${Date.now()}`, title: cfg.mode === "random" ? `Random con ${other}` : `Sessione con ${others.join(", ")}`, participants: cfg.participants, beat: cfg.beat.id, secs: sum.secs, date: "Adesso" });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const Row = ({ l, v }: { l: string; v: React.ReactNode }) => <div className="flex items-start justify-between gap-4 border-b border-border py-3 last:border-0"><span className="text-sm text-muted-foreground">{l}</span><span className="text-right font-semibold">{v}</span></div>;
  return (
    <div className="no-scrollbar absolute inset-0 z-20 flex flex-col overflow-y-auto bg-background px-6 safe-top animate-fade-up md:px-[max(1.5rem,calc((100%-30rem)/2))]">
      <p className="mt-6 text-center text-xs font-semibold uppercase tracking-[0.3em] text-primary">Beat the distance</p>
      <h1 className="mt-2 text-center font-display text-3xl font-bold">Sessione terminata</h1>
      <div className="mt-5 flex justify-center -space-x-3">{cfg.participants.map((p, i) => <Avatar key={p} name={p} photo={i === 0 ? s.me.photo : null} size={64} active={i === 0} className="border-2 border-background" />)}</div>
      <div className="mt-5 rounded-2xl border border-border bg-surface px-4">
        <Row l="Durata" v={<span className="font-display text-xl tabular-nums">{fmt(sum.secs)}</span>} />
        <Row l="Beat" v={`${cfg.beat.title} — ${cfg.beat.producer}`} />
        <Row l="BPM" v={cfg.beat.bpm} />
        <Row l={`Partecipanti (${cfg.participants.length})`} v={cfg.participants.join(", ")} />
        {cfg.turnOn && <Row l="Turni" v={sum.turns} />}
        {cfg.turnOn && <Row l="Turni per partecipante" v={<span className="text-sm">{cfg.participants.map((p) => `${p} ${sum.perUser[p] ?? 0}`).join(" · ")}</span>} />}
      </div>
      {canAdd && (
        <button disabled={added} onClick={() => { s.addBuddy(other!); setAdded(true); }} className={`press mt-4 flex items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold ${added ? "bg-purple/20 text-purple-light" : "bg-surface-2"}`}>
          {added ? <><Check className="h-4 w-4" />Buddy aggiunto</> : <><UserPlus className="h-4 w-4" />Aggiungi ai Buddy</>}
        </button>
      )}
      <div className="mt-auto space-y-3 pb-2 pt-6 safe-bottom">
        <button onClick={() => { s.reset(); s.push({ k: "room" }); }} className="press glow-red w-full rounded-full bg-primary py-4 font-display text-lg font-bold">Nuova Beat Room</button>
        <button onClick={() => { s.reset(); s.goTab("home"); }} className="press w-full rounded-full bg-surface py-4 font-semibold">Torna alla Home</button>
      </div>
    </div>
  );
}
