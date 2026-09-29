import { useEffect, useRef, useState } from "react";
import { Search, QrCode, Pencil, Play, Pause, SkipBack, SkipForward, Volume2, Bookmark, Share2, Check, Camera, Lock, TrendingUp, TrendingDown, Minus, WifiOff, MoreHorizontal } from "lucide-react";
import { BEATS, USERS, PRODUCERS, FREESTYLER_RANKING, PRODUCER_RANKING, FOLLOWERS, FOLLOWING, SAVED_SESSIONS, GENRES, userByName, producerByName, beatById, fmt, kfmt, durSecs, type Session } from "./data";
import { useStore } from "./store";
import { Avatar, Cover, Screen, BeatRow, Chip, Modal, Logo, beatIdx, Wave, useIsDesktop, fileToDataUrl, validUsername } from "./ui";

function Tabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string][]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="flex rounded-full bg-surface p-1 text-sm font-semibold">
      {tabs.map(([k, l]) => <button key={k} onClick={() => onChange(k)} className={`flex-1 rounded-full py-2 transition ${value === k ? "bg-foreground text-background" : "text-muted-foreground"}`}>{l}</button>)}
    </div>
  );
}

function FollowBtn({ name }: { name: string }) {
  const s = useStore();
  const on = s.following.has(name);
  return <button onClick={(e) => { e.stopPropagation(); s.toggleFollow(name); }} className={`press shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold ${on ? "bg-surface-2" : "bg-primary text-primary-foreground"}`}>{on ? "Seguito" : "Segui"}</button>;
}

function UserRow({ name, info, producer }: { name: string; info: string; producer?: boolean }) {
  const s = useStore();
  return (
    <button onClick={() => s.push(producer ? { k: "producer", name } : { k: "user", name })} className="flex w-full items-center gap-3 py-2.5 text-left">
      <Avatar name={name} />
      <div className="min-w-0 flex-1"><p className="truncate font-semibold">{producer ? "@" + name : name}</p><p className="truncate text-xs text-muted-foreground">{info}</p></div>
      <FollowBtn name={name} />
    </button>
  );
}

function Ranking() {
  const s = useStore();
  const [rank, setRank] = useState<"f" | "p">("f");
  return (
    <>
      <div className="mb-3 flex gap-2">
        {([["f", "Freestyler"], ["p", "Producer"]] as const).map(([k, l]) => <button key={k} onClick={() => setRank(k)} className={`press rounded-full border px-4 py-1.5 text-xs font-semibold ${rank === k ? "border-purple bg-purple/20 text-purple-light" : "border-border text-muted-foreground"}`}>{l}</button>)}
      </div>
      {rank === "f" && FREESTYLER_RANKING.map((u, i) => (
        <button key={u.name} onClick={() => s.push({ k: "user", name: u.name })} className={`flex w-full items-center gap-3 rounded-2xl p-2.5 text-left hover:bg-surface-2 ${i < 3 ? "mb-1 border bg-surface " + (i === 0 ? "border-primary" : "border-border") : ""}`}>
          <span className={`w-6 text-center font-display font-bold ${i === 0 ? "text-xl text-primary" : i < 3 ? "text-lg" : "text-muted-foreground"}`}>{i + 1}</span>
          <Avatar name={u.name} size={38} active={i === 0} />
          <div className="min-w-0 flex-1"><p className="truncate font-semibold">{u.name}</p><p className="truncate text-[11px] text-muted-foreground">{u.hours} h · {u.sessions} sessioni · {kfmt(u.followers)} follower</p></div>
          {u.delta > 0 ? <TrendingUp className="h-4 w-4 text-purple-light" /> : u.delta < 0 ? <TrendingDown className="h-4 w-4 text-muted-foreground" /> : <Minus className="h-4 w-4 text-muted-foreground" />}
        </button>
      ))}
      {rank === "p" && PRODUCER_RANKING.map((p, i) => (
        <button key={p.name} onClick={() => s.push({ k: "producer", name: p.name })} className={`flex w-full items-center gap-3 rounded-2xl p-2.5 text-left hover:bg-surface-2 ${i < 3 ? "mb-1 border bg-surface " + (i === 0 ? "border-primary" : "border-border") : ""}`}>
          <span className={`w-6 text-center font-display font-bold ${i === 0 ? "text-xl text-primary" : i < 3 ? "text-lg" : "text-muted-foreground"}`}>{i + 1}</span>
          <Avatar name={p.name} size={38} active={i === 0} />
          <div className="min-w-0 flex-1"><p className="truncate font-semibold">@{p.name}</p><p className="truncate text-[11px] text-muted-foreground">{BEATS.filter((b) => b.producer === "@" + p.name).length} beat · {kfmt(p.uses)} utilizzi · {kfmt(p.plays)} ascolti</p></div>
        </button>
      ))}
    </>
  );
}

export function SearchScreen() {
  const desk = useIsDesktop();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"f" | "p" | "b" | "c">("f");
  useEffect(() => { if (desk && tab === "c") setTab("f"); }, [desk, tab]);
  const f = (x: string) => x.toLowerCase().includes(q.toLowerCase().replace("@", ""));
  const users = USERS.filter((u) => f(u.name));
  const prods = PRODUCERS.filter((p) => f(p.name));
  const beats = BEATS.filter((b) => f(b.title) || f(b.producer) || f(b.genre));
  const tabs: ["f" | "p" | "b" | "c", string][] = [["f", "Freestyler"], ["p", "Producer"], ["b", "Beat"]];
  if (!desk) tabs.push(["c", "Classifica"]);
  return (
    <div className="px-5 animate-fade-up md:px-8 lg:pt-4">
      <h1 className="pt-2 font-display text-3xl font-bold tracking-tight">Cerca</h1>
      <div className="mt-4 flex items-center gap-2 rounded-2xl bg-surface px-4 py-3 lg:py-4">
        <Search className="h-5 w-5 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca utenti, beat o producer" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground lg:text-base" />
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <div className="min-w-0">
          <div className="mt-4 lg:max-w-md"><Tabs tabs={tabs} value={tab} onChange={setTab} /></div>
          <div className="mt-4 pb-6">
            {tab === "f" && <div className="md:grid md:grid-cols-2 md:gap-x-8">{users.map((u) => <UserRow key={u.name} name={u.name} info={`${u.genres[0]} · ${u.city}`} />)}</div>}
            {tab === "p" && <div className="md:grid md:grid-cols-2 md:gap-x-8">{prods.map((p) => <UserRow key={p.name} name={p.name} info={`${BEATS.filter((b) => b.producer === "@" + p.name).length} beat · ${kfmt(p.followers)} follower`} producer />)}</div>}
            {tab === "b" && <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">{beats.map((b) => <BeatRow key={b.id} b={b} pill />)}</div>}
            {((tab === "f" && !users.length) || (tab === "p" && !prods.length) || (tab === "b" && !beats.length)) && <p className="py-10 text-center text-sm text-muted-foreground">Nessun risultato per “{q}”</p>}
            {tab === "c" && <Ranking />}
          </div>
        </div>
        <aside className="mt-4 hidden self-start rounded-3xl border border-border bg-surface/50 p-4 lg:block">
          <h2 className="mb-3 font-display text-lg font-bold">Classifica</h2>
          <Ranking />
        </aside>
      </div>
    </div>
  );
}

function Stat({ v, l, onClick, red }: { v: string | number; l: string; onClick?: () => void; red?: boolean }) {
  return <button onClick={onClick} disabled={!onClick} className="press flex-1 text-center"><p className={`font-display text-lg font-bold ${red ? "text-primary" : ""}`}>{v}</p><p className="text-[11px] text-muted-foreground">{l}</p></button>;
}

export function UserProfile({ name }: { name: string }) {
  const s = useStore();
  const u = userByName(name);
  const isBuddy = s.buddies.some((b) => b.name === name);
  const sessions = SAVED_SESSIONS.map((x, i) => ({ ...x, id: `${name}-${i}`, title: `${name} — sessione #${12 - i}`, participants: [name, ...x.participants.slice(1)] }));
  return (
    <Screen onBack={s.pop}>
      <div className="flex flex-col items-center px-5 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_220px] lg:items-center lg:gap-8">
        <div className="flex flex-col items-center lg:flex-row lg:items-center lg:gap-5">
        <Avatar name={u.name} size={92} active />
        <div className="flex flex-col items-center lg:items-start">
        <h1 className="mt-3 font-display text-2xl font-bold lg:mt-0">{u.name}</h1>
        <p className="text-sm text-muted-foreground">{u.city} · <span className="text-primary">★</span> <span className="font-semibold text-foreground">{s.userRating(name).avg.toFixed(1)}</span> rating medio</p>
        <p className="mt-2 text-center text-sm lg:text-left">{u.bio}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">{u.genres.map((g) => <Chip key={g} purple>{g}</Chip>)}</div>
        </div></div>
        <div className="mt-5 flex w-full rounded-2xl border border-border bg-surface py-3 lg:mt-0">
          <Stat v={kfmt(u.followers + (s.following.has(name) ? 1 : 0))} l="Follower" /><Stat v={u.following} l="Seguiti" /><Stat v={u.buddies} l="Buddy" /><Stat v={`${u.hours} h`} l="Freestyle" red /><Stat v={u.sessions} l="Sessioni" />
        </div>
        <div className="mt-4 flex w-full gap-2 lg:mt-0 lg:flex-col">
          <button onClick={() => s.toggleFollow(name)} className={`press flex-1 rounded-full py-3 font-semibold ${s.following.has(name) ? "bg-surface-2" : "bg-primary"}`}>{s.following.has(name) ? "Seguito" : "Segui"}</button>
          <button disabled={isBuddy} onClick={() => s.addBuddy(name)} className={`press flex-1 rounded-full py-3 font-semibold ${isBuddy ? "bg-purple/20 text-purple-light" : "bg-surface-2"}`}>{isBuddy ? "Buddy ✓ (vi seguite)" : "Aggiungi Buddy"}</button>
        </div>
      </div>
      <h2 className="px-5 pb-2 pt-6 font-display text-lg font-bold lg:pt-10">Pubblicazioni</h2>
      <div className="grid grid-cols-1 gap-2 px-4 pb-40 lg:grid-cols-2">{sessions.map((x) => <SessionCard key={x.id} s={x} />)}</div>
    </Screen>
  );
}

export function ProducerProfile({ name }: { name: string }) {
  const s = useStore();
  const p = producerByName(name);
  const beats = BEATS.filter((b) => b.producer === "@" + p.name);
  const rs = beats.map((b) => s.beatRating(b));
  const tot = rs.reduce((a, r) => a + r.count, 0);
  const avg = tot ? rs.reduce((a, r) => a + r.avg * r.count, 0) / tot : 0;
  return (
    <Screen onBack={s.pop}>
      <div className="mx-auto flex max-w-2xl flex-col items-center px-5">
        <Avatar name={p.name} size={92} active />
        <h1 className="mt-3 font-display text-2xl font-bold">@{p.name}</h1>
        <Chip purple>Producer</Chip>
        <p className="mt-2 text-center text-sm">{p.bio}</p>
        <p className="mt-2 text-sm text-muted-foreground">Valutazione media beat <span className="font-display font-bold text-foreground"><span className="text-primary">★</span> {avg.toFixed(1)}</span> · {tot} valutazioni</p>
        <div className="mt-5 flex w-full rounded-2xl border border-border bg-surface py-3">
          <Stat v={kfmt(p.followers + (s.following.has(p.name) ? 1 : 0))} l="Follower" /><Stat v={p.following} l="Seguiti" /><Stat v={beats.length} l="Beat" /><Stat v={kfmt(p.plays)} l="Ascolti" red /><Stat v={kfmt(p.uses)} l="Utilizzi" />
        </div>
        <button onClick={() => s.toggleFollow(p.name)} className={`press mt-4 w-full rounded-full py-3 font-semibold ${s.following.has(p.name) ? "bg-surface-2" : "bg-primary"}`}>{s.following.has(p.name) ? "Seguito" : "Segui"}</button>
      </div>
      <h2 className="px-5 pb-2 pt-6 font-display text-lg font-bold">Beat principali</h2>
      <div className="grid grid-cols-1 gap-2 px-4 lg:grid-cols-2">{beats.map((b) => <BeatRow key={b.id} b={b} pill noProducerLink />)}</div>
      <h2 className="px-5 pb-2 pt-6 font-display text-lg font-bold">Recenti</h2>
      <div className="space-y-2 px-4 pb-40">{[...beats].reverse().slice(0, 2).map((b) => <BeatRow key={b.id} b={b} pill noProducerLink />)}</div>
    </Screen>
  );
}

export function SessionCard({ s: x }: { s: Session }) {
  const s = useStore();
  const b = beatById(x.beat);
  return (
    <div className="flex min-w-0 max-w-full items-center gap-3 rounded-2xl border border-border bg-surface p-2 pr-3">
      <button onClick={() => s.push({ k: "session", s: x })} className="press relative"><Cover index={beatIdx(b) + 3} title={b.title} size={56} /><span className="absolute inset-0 grid place-items-center"><Play className="h-5 w-5" fill="currentColor" /></span></button>
      <button onClick={() => s.push({ k: "session", s: x })} className="min-w-0 flex-1 text-left">
        <p className="truncate font-semibold" title={x.title}>{x.title}</p>
        <p className="truncate text-xs text-muted-foreground">{x.visibility === "private" && <Lock className="mr-1 inline h-3 w-3 align-[-1px]" />}{x.participants.join(", ")} · {b.title}</p>
        <p className="text-[11px] text-muted-foreground">{fmt(x.secs)} · {x.date}</p>
      </button>
      <button onClick={() => s.toggleSaveSession(x.id)} aria-label="Salva" className="press p-1"><Bookmark className={`h-5 w-5 ${s.savedSessions.has(x.id) ? "text-primary" : "text-muted-foreground"}`} fill={s.savedSessions.has(x.id) ? "currentColor" : "none"} /></button>
      <button onClick={() => s.toast("Opzioni sessione")} aria-label="Menu" className="press p-1 text-muted-foreground"><MoreHorizontal className="h-5 w-5" /></button>
    </div>
  );
}

export function ProfileScreen() {
  const s = useStore();
  const [qr, setQr] = useState(false);
  const t = s.profileTab;
  const pubs = s.mySessions.filter((x) => x.visibility !== "private");
  const privs = s.mySessions.filter((x) => x.visibility === "private");
  const allSessions = [...pubs, ...SAVED_SESSIONS];
  const savedS = allSessions.filter((x) => s.savedSessions.has(x.id));
  const savedB = BEATS.filter((b) => s.saved.has(b.id));
  const dl = BEATS.filter((b) => s.downloads.has(b.id));
  const hours = 24 + Math.floor(s.mySessions.reduce((a, x) => a + x.secs, 0) / 3600);
  return (
    <div className="animate-fade-up">
      <div className="flex justify-end gap-2 px-5 pt-2 md:px-8 lg:pt-6">
        <button onClick={() => s.push({ k: "edit" })} aria-label="Modifica profilo" className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><Pencil className="h-4 w-4" /></button>
        <button onClick={() => setQr(true)} aria-label="QR code" className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><QrCode className="h-5 w-5" /></button>
      </div>
      <div className="flex flex-col items-center px-5 md:px-8 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_200px] lg:items-center lg:gap-8">
        <div className="flex flex-col items-center lg:flex-row lg:items-center lg:gap-5">
        <Avatar name={s.me.name} photo={s.me.photo} size={96} active />
        <div className="flex flex-col items-center lg:items-start">
        <h1 className="mt-3 font-display text-2xl font-bold lg:mt-0">{s.me.name}</h1>
        <p className="text-muted-foreground">@{s.me.username}</p>
        <p className="mt-2 text-center text-sm lg:text-left">{s.me.bio}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">{s.me.genres.map((g) => <Chip key={g} purple>{g}</Chip>)}</div>
        </div></div>
        <div className="mt-5 flex w-full rounded-2xl border border-border bg-surface py-3 lg:mt-0">
          <Stat v={`${hours} h`} l="Freestyle" red /><Stat v={s.mySessions.length + 38} l="Sessioni" />
          <Stat v={128} l="Follower" onClick={() => s.push({ k: "follows", mode: "followers" })} />
          <Stat v={s.following.size} l="Seguiti" onClick={() => s.push({ k: "follows", mode: "following" })} />
          <Stat v={s.buddies.length} l="Buddy" onClick={() => s.push({ k: "follows", mode: "buddies" })} />
        </div>
        <button onClick={() => s.push({ k: "edit" })} className="press mt-3 w-full rounded-full bg-surface-2 py-2.5 text-sm font-semibold lg:mt-0 lg:py-3">Modifica profilo</button>
      </div>
      <div className="mt-5 flex border-b border-border px-5 text-sm font-semibold md:mx-8 md:px-0 lg:mt-10 lg:max-w-lg">
        {["Pubblicazioni", "Salvati", "Download"].map((l, i) => <button key={l} onClick={() => s.setProfileTab(i)} className={`flex-1 border-b-2 pb-3 ${t === i ? "border-primary text-foreground" : "border-transparent text-muted-foreground"}`}>{l}</button>)}
      </div>
      <div className="grid grid-cols-1 gap-2 p-4 md:px-8 lg:grid-cols-2">
        {t === 0 && (pubs.length ? pubs.map((x) => <SessionCard key={x.id} s={x} />) : <p className="px-1 text-sm text-muted-foreground">Nessuna pubblicazione. Salva un freestyle come pubblico.</p>)}
        {t === 1 && (
          <>
            {privs.length > 0 && <>
              <p className="flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground lg:col-span-2"><Lock className="h-3 w-3" />I tuoi freestyle privati</p>
              {privs.map((x) => <SessionCard key={x.id} s={x} />)}
              <div className="h-2 lg:col-span-2" />
            </>}
            <p className="px-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground lg:col-span-2">Sessioni salvate</p>
            {savedS.length ? savedS.map((x) => <SessionCard key={x.id} s={x} />) : <p className="px-1 text-sm text-muted-foreground">Nessuna sessione salvata.</p>}
            <p className="px-1 pt-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground lg:col-span-2">Beat preferiti</p>
            {savedB.length ? savedB.map((b) => <BeatRow key={b.id} b={b} pill />) : <p className="px-1 text-sm text-muted-foreground">Salva un beat con l’icona segnalibro.</p>}
          </>
        )}
        {t === 2 && (dl.length ? dl.map((b) => (
          <div key={b.id}>
            <BeatRow b={b} pill />
            <p className="flex items-center gap-1 px-3 pt-1 text-[11px] text-purple-light"><Check className="h-3 w-3" />Disponibile offline</p>
          </div>
        )) : <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground"><WifiOff className="h-6 w-6" />Nessun beat scaricato.<br />Usa l’icona download su un beat.</div>)}
      </div>
      {qr && <QrModal onClose={() => setQr(false)} />}
    </div>
  );
}

export function QrModal({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const cells = Array.from({ length: 21 * 21 }, (_, i) => ((i * 7919) % 13) % 3 === 0 || (i * 31) % 7 === 1);
  const finder = (r: number, c: number) => [[0, 0], [0, 14], [14, 0]].some(([y, x]) => r >= y! && r < y! + 7 && c >= x! && c < x! + 7);
  return (
    <Modal onClose={onClose}>
      <div className="text-center">
        <h2 className="font-display text-2xl font-bold">Il tuo Beat Room</h2>
        <p className="mt-1 text-sm text-muted-foreground">Fatti aggiungere dai tuoi amici</p>
        <div className="relative mx-auto mt-5 grid aspect-square w-52 grid-cols-[repeat(21,1fr)] rounded-2xl bg-foreground p-3">
          {cells.map((on, i) => {
            const r = Math.floor(i / 21), c = i % 21;
            let fill = on;
            if (finder(r, c)) { const [y, x] = (r < 7 ? (c < 7 ? [0, 0] : [0, 14]) : [14, 0]) as [number, number]; const dr = r - y, dc = c - x; fill = dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4); }
            return <span key={i} className={fill ? "bg-background" : ""} />;
          })}
          <div className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-foreground"><Logo className="h-12 w-12" /></div>
        </div>
        <p className="mt-4 font-display font-bold">@{s.me.username}</p>
        <button onClick={s.openShare} className="press mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-surface-2 py-3.5 font-semibold"><Share2 className="h-4 w-4" />Condividi link</button>
        <button onClick={onClose} className="press mt-2 w-full rounded-full bg-primary py-3.5 font-semibold text-primary-foreground">Chiudi</button>
      </div>
    </Modal>
  );
}

export function FollowsScreen({ mode }: { mode: "followers" | "following" | "buddies" }) {
  const s = useStore();
  const list = mode === "followers" ? FOLLOWERS : mode === "following" ? [...s.following] : s.buddies.map((b) => b.name);
  const sub = mode === "followers" ? "Persone che seguono te." : mode === "following" ? "Persone che segui tu." : "Vi seguite a vicenda: potete invitarvi in Beat Room.";
  return (
    <Screen onBack={s.pop} title={mode === "followers" ? "Follower" : mode === "following" ? "Seguiti" : "Buddy"} sub={sub}>
      <div className="px-5 pb-10 pt-3 md:grid md:grid-cols-2 md:gap-x-8">
        {list.map((n) => { const isP = PRODUCERS.some((p) => p.name === n); const u = userByName(n); return <UserRow key={n} name={n} producer={isP} info={isP ? "Producer" : `${u.genres[0]} · ${u.city}`} />; })}
      </div>
    </Screen>
  );
}

export function EditProfile() {
  const s = useStore();
  const [m, setM] = useState(s.me);
  const fileRef = useRef<HTMLInputElement>(null);
  const field = (label: string, key: "name" | "username" | "bio" | "instagram", area?: boolean) => (
    <label className="block">
      <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{label}</span>
      {area ? <textarea value={m[key]} onChange={(e) => setM({ ...m, [key]: e.target.value })} rows={3} className="mt-1 w-full resize-none rounded-2xl bg-surface px-4 py-3 text-sm outline-none" />
        : <input value={m[key]} onChange={(e) => setM({ ...m, [key]: e.target.value })} className="mt-1 w-full rounded-2xl bg-surface px-4 py-3 text-sm outline-none" />}
    </label>
  );
  return (
    <Screen onBack={s.pop} title="Modifica profilo" right={<button onClick={() => { const e = validUsername(m.username) ?? (!m.name.trim() ? "Inserisci il nome" : null); if (e) { s.toast(e); return; } s.setMe({ ...m, name: m.name.trim() }); s.toast("Profilo aggiornato"); s.pop(); }} className="press rounded-full bg-primary px-4 py-2 text-sm font-semibold">Salva</button>}>
      <div className="space-y-4 px-5 pb-40 pt-4">
        <div className="flex flex-col items-center gap-2">
          <button onClick={() => fileRef.current?.click()} className="press relative"><Avatar name={m.name} photo={m.photo} size={96} active /><span className="absolute bottom-0 right-0 grid h-8 w-8 place-items-center rounded-full bg-foreground text-background"><Camera className="h-4 w-4" /></span></button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) fileToDataUrl(f).then((photo) => setM((x) => ({ ...x, photo }))).catch(() => s.toast("Foto non valida")); }} />
          <span className="text-xs text-muted-foreground">Cambia foto</span>
        </div>
        {field("Nome", "name")}{field("Username", "username")}{field("Bio", "bio", true)}
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Generi preferiti</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {GENRES.map((g) => { const on = m.genres.includes(g); return <button key={g} onClick={() => setM({ ...m, genres: on ? m.genres.filter((x) => x !== g) : [...m.genres, g] })} className={`press rounded-full border px-3 py-1.5 text-sm ${on ? "border-purple bg-purple/20 text-purple-light" : "border-border text-muted-foreground"}`}>{g}</button>; })}
          </div>
        </div>
        {field("Instagram", "instagram")}
      </div>
    </Screen>
  );
}

export function SessionPlayer({ s: x }: { s: Session }) {
  const s = useStore();
  const b = beatById(x.beat);
  const [t, setT] = useState(0);
  const [on, setOn] = useState(true);
  const [vol, setVol] = useState(80);
  const desk = useIsDesktop();
  useEffect(() => { s.setPlaying(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!on) return; const i = setInterval(() => setT((v) => (v + 1 >= x.secs ? (setOn(false), x.secs) : v + 1)), 1000); return () => clearInterval(i); }, [on, x.secs]);
  const barRef = useRef<HTMLDivElement>(null);
  const seek = (e: React.MouseEvent) => { const r = barRef.current!.getBoundingClientRect(); setT(Math.round(((e.clientX - r.left) / r.width) * x.secs)); };
  return (
    <Screen onBack={s.pop}>
      <div className="flex flex-col items-center px-6 pb-40 pt-2 lg:mx-auto lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-center lg:gap-12 lg:pt-8">
        <div className="flex flex-col items-center"><div className="relative">
          <Cover index={beatIdx(b) + 3} title={b.title} size={desk ? 380 : 260} rounded="rounded-3xl" big />
          <div className="absolute inset-x-0 bottom-4 flex justify-center"><Wave playing={on} bars={24} tall={32} /></div>
        </div>
        <h1 className="mt-6 max-w-full break-words text-center font-display text-2xl font-bold">{x.title}</h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">{x.participants.join(", ")}</p>
        </div><div className="flex w-full flex-col items-center">
        <p className="mt-1 text-xs text-muted-foreground">{b.title} — <button onClick={() => s.push({ k: "producer", name: b.producer })} className="underline">{b.producer}</button> · {x.date}</p>
        <div ref={barRef} onClick={seek} className="relative mt-7 h-6 w-full cursor-pointer">
          <div className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-full bg-surface-2" />
          <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary" style={{ width: `${(t / x.secs) * 100}%` }} />
          <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground" style={{ left: `${(t / x.secs) * 100}%` }} />
        </div>
        <div className="flex w-full justify-between text-xs tabular-nums text-muted-foreground"><span>{fmt(t)}</span><span>{fmt(x.secs)}</span></div>
        <div className="mt-4 flex items-center gap-8">
          <button onClick={() => setT((v) => Math.max(0, v - 15))} className="press"><SkipBack className="h-7 w-7" fill="currentColor" /></button>
          <button onClick={() => { if (t >= x.secs) setT(0); setOn((o) => !o); }} className="press grid h-16 w-16 place-items-center rounded-full bg-primary">{on ? <Pause className="h-7 w-7" fill="currentColor" /> : <Play className="h-7 w-7 translate-x-0.5" fill="currentColor" />}</button>
          <button onClick={() => setT((v) => Math.min(x.secs, v + 15))} className="press"><SkipForward className="h-7 w-7" fill="currentColor" /></button>
        </div>
        <div className="mt-6 flex w-full items-center gap-3"><Volume2 className="h-5 w-5 text-muted-foreground" /><input type="range" value={vol} onChange={(e) => setVol(Number(e.target.value))} className="flex-1 accent-[var(--purple)]" /></div>
        <div className="mt-5 flex w-full gap-2">
          <button onClick={() => s.toggleSaveSession(x.id)} className="press flex flex-1 items-center justify-center gap-2 rounded-full bg-surface py-3 text-sm font-semibold"><Bookmark className={`h-4 w-4 ${s.savedSessions.has(x.id) ? "text-primary" : ""}`} fill={s.savedSessions.has(x.id) ? "currentColor" : "none"} />{s.savedSessions.has(x.id) ? "Salvata" : "Salva"}</button>
          <button onClick={s.openShare} className="press flex flex-1 items-center justify-center gap-2 rounded-full bg-surface py-3 text-sm font-semibold"><Share2 className="h-4 w-4" />Condividi</button>
        </div>
        </div>
      </div>
    </Screen>
  );
}

export { durSecs };
