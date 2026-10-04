import { notifTarget } from "./notifications";
import { PushSettings } from "./PushSettings";
import { ModeSwitch } from "./screens-producer";
import { DemoSwitchButton } from "./DemoSwitch";
import { useEffect, useRef, useState } from "react";
import { Search, QrCode, Pencil, Play, Pause, SkipBack, SkipForward, Volume2, Bookmark, Share2, Check, Camera, Lock, TrendingUp, TrendingDown, Minus, WifiOff, MoreHorizontal, Settings, LogOut } from "lucide-react";
import { BEATS, USERS, PRODUCERS, FREESTYLER_RANKING, PRODUCER_RANKING, FOLLOWING, SAVED_SESSIONS, GENRES, userByName, producerByName, beatById, beatStats, isDbBeat, fmt, kfmt, durSecs, type Session } from "./data";
import { useStore } from "./store";
import { ROLE_LABEL, type Role } from "./social";
import { AvatarPicker, RolePicker } from "./screens-auth";
import { Avatar, Cover, Screen, BeatRow, Chip, Modal, Logo, beatIdx, Wave, Sheet, useIsDesktop, fileToDataUrl, validUsername } from "./ui";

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
  return <button onClick={(e) => { e.stopPropagation(); s.toggleFollow(name); }} className={`press shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold ${on ? "bg-surface-2" : "bg-primary text-primary-foreground"}`}>{on ? "Following" : "Follow"}</button>;
}

function UserRow({ name, info, producer }: { name: string; info: string; producer?: boolean }) {
  const s = useStore();
  const r = s.real(name);
  return (
    <button onClick={() => s.push(producer ? { k: "producer", name } : { k: "user", name })} className="flex w-full items-center gap-3 py-2.5 text-left">
      <Avatar name={r?.profile.display_name ?? name} photo={r?.profile.avatar_url ?? null} />
      <div className="min-w-0 flex-1"><p className="truncate font-semibold">{producer || r ? "@" + name : name}</p><p className="truncate text-xs text-muted-foreground">{info}</p></div>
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
          <div className="min-w-0 flex-1"><p className="truncate font-semibold">{u.name}</p><p className="truncate text-[11px] text-muted-foreground">{u.hours} h · {u.sessions} sessions · {kfmt(u.followers)} followers</p></div>
          {u.delta > 0 ? <TrendingUp className="h-4 w-4 text-purple-light" /> : u.delta < 0 ? <TrendingDown className="h-4 w-4 text-muted-foreground" /> : <Minus className="h-4 w-4 text-muted-foreground" />}
        </button>
      ))}
      {rank === "p" && PRODUCER_RANKING.map((p, i) => (
        <button key={p.name} onClick={() => s.push({ k: "producer", name: p.name })} className={`flex w-full items-center gap-3 rounded-2xl p-2.5 text-left hover:bg-surface-2 ${i < 3 ? "mb-1 border bg-surface " + (i === 0 ? "border-primary" : "border-border") : ""}`}>
          <span className={`w-6 text-center font-display font-bold ${i === 0 ? "text-xl text-primary" : i < 3 ? "text-lg" : "text-muted-foreground"}`}>{i + 1}</span>
          <Avatar name={p.name} size={38} active={i === 0} />
          <div className="min-w-0 flex-1"><p className="truncate font-semibold">@{p.name}</p><p className="truncate text-[11px] text-muted-foreground">{BEATS.filter((b) => b.producer === "@" + p.name).length} beats · {kfmt(p.uses)} uses · {kfmt(p.plays)} plays</p></div>
        </button>
      ))}
    </>
  );
}

export function SearchScreen() {
  const desk = useIsDesktop();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"u" | "f" | "p" | "b" | "c">("u");
  useEffect(() => { if (desk && tab === "c") setTab("u"); }, [desk, tab]);
  const f = (x: string) => x.toLowerCase().includes(q.toLowerCase().replace("@", ""));
  const s = useStore();
  const users = USERS.filter((u) => f(u.name));
  const prods = PRODUCERS.filter((p) => f(p.name));
  const realMatch = s.profiles.filter((p) => f(p.username) || f(p.display_name));
  const realF = realMatch.filter((p) => p.role !== "producer");
  const realP = realMatch.filter((p) => p.role !== "freestyler");
  const beats = BEATS.filter((b) => f(b.title) || f(b.producer) || f(b.genre));
  const tabs: ["u" | "f" | "p" | "b" | "c", string][] = [["u", "Users"], ["f", "Freestylers"], ["p", "Producers"], ["b", "Beats"]];
  if (!desk) tabs.push(["c", "Top"]);
  return (
    <div className="px-5 animate-fade-up md:px-8 lg:pt-4">
      <h1 className="pt-2 font-display text-3xl font-bold tracking-tight">Search</h1>
      <div className="mt-4 flex items-center gap-2 rounded-2xl bg-surface px-4 py-3 lg:py-4">
        <Search className="h-5 w-5 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search users, beats, or producers" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground lg:text-base" />
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <div className="min-w-0">
          <div className="mt-4 lg:max-w-md"><Tabs tabs={tabs} value={tab} onChange={setTab} /></div>
          <div className="mt-4 pb-6">
            {tab === "u" && <div className="md:grid md:grid-cols-2 md:gap-x-8">
              {realMatch.map((p) => <UserRow key={p.id} name={p.username} info={`${p.display_name} · ${ROLE_LABEL[p.role]}`} producer={p.role === "producer"} />)}
              {users.map((u) => <UserRow key={u.name} name={u.name} info={`${u.genres[0]} · Freestyler`} />)}
              {prods.map((p) => <UserRow key={p.name} name={p.name} info="Producer" producer />)}</div>}
            {tab === "f" && <div className="md:grid md:grid-cols-2 md:gap-x-8">
              {realF.map((p) => <UserRow key={p.id} name={p.username} info={`${p.display_name} · ${ROLE_LABEL[p.role]}`} />)}
              {users.map((u) => <UserRow key={u.name} name={u.name} info={`${u.genres[0]} · ${u.city}`} />)}</div>}
            {tab === "p" && <div className="md:grid md:grid-cols-2 md:gap-x-8">
              {realP.map((p) => <UserRow key={p.id} name={p.username} info={`${p.display_name} · ${ROLE_LABEL[p.role]}`} producer />)}
              {prods.map((p) => <UserRow key={p.name} name={p.name} info={`${BEATS.filter((b) => b.producer === "@" + p.name).length} beats · ${kfmt(p.followers)} followers`} producer />)}</div>}
            {tab === "b" && <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">{beats.map((b) => <BeatRow key={b.id} b={b} pill />)}</div>}
            {((tab === "u" && !users.length && !prods.length && !realMatch.length) || (tab === "f" && !users.length && !realF.length) || (tab === "p" && !prods.length && !realP.length) || (tab === "b" && !beats.length)) && <p className="py-10 text-center text-sm text-muted-foreground">No results for “{q}”</p>}
            {tab === "c" && <Ranking />}
          </div>
        </div>
        <aside className="mt-4 hidden self-start rounded-3xl border border-border bg-surface/50 p-4 lg:sticky lg:top-4 lg:block lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto no-scrollbar">
          <h2 className="mb-3 font-display text-lg font-bold">Leaderboard</h2>
          <Ranking />
        </aside>
      </div>
    </div>
  );
}

function Stat({ v, l, onClick, red }: { v: string | number; l: string; onClick?: () => void; red?: boolean }) {
  return <button onClick={onClick} disabled={!onClick} className="press flex-1 text-center"><p className={`font-display text-lg font-bold ${red ? "text-primary" : ""}`}>{v}</p><p className="text-[11px] text-muted-foreground">{l}</p></button>;
}

function RoleBadge({ role }: { role: Role }) {
  return <span className="mt-1.5 inline-block rounded-full border border-purple/40 bg-purple/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-purple-light">{ROLE_LABEL[role]}</span>;
}

/** Profile of a real Beat Room account */
function RealProfile({ name }: { name: string }) {
  const s = useStore();
  const r = s.real(name)!;
  const p = r.profile;
  const on = s.following.has(name);
  const isBuddy = s.buddies.some((b) => b.name === name);
  const followsMe = s.myFollowers.includes(name);
  return (
    <Screen onBack={s.pop}>
      <div className="flex flex-col items-center px-5 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_220px] lg:items-center lg:gap-8">
        <div className="flex flex-col items-center lg:flex-row lg:items-center lg:gap-5">
          <Avatar name={p.display_name} photo={p.avatar_url} size={92} active />
          <div className="flex flex-col items-center lg:items-start">
            <h1 className="mt-3 font-display text-2xl font-bold lg:mt-0">{p.display_name}</h1>
            <p className="text-sm text-muted-foreground">@{p.username}{p.city ? ` · ${p.city}` : ""}</p>
            <RoleBadge role={p.role} />
            {p.bio && <p className="mt-2 text-center text-sm lg:text-left">{p.bio}</p>}
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">{p.genres.map((g) => <Chip key={g} purple>{g}</Chip>)}</div>
          </div>
        </div>
        <div className="mt-5 flex w-full rounded-2xl border border-border bg-surface py-3 lg:mt-0">
          <Stat v={r.followers.length} l="Followers" /><Stat v={r.following.length} l="Following" /><Stat v={r.buddies.length} l="Buddy" />
        </div>
        <div className="mt-4 flex w-full flex-col gap-2">
          <button onClick={() => s.toggleFollow(name)} className={`press w-full rounded-full py-3 font-semibold ${on ? "bg-surface-2" : "bg-primary"}`}>{on ? "Following" : followsMe ? "Follow back" : "Follow"}</button>
          {isBuddy ? <p className="rounded-full bg-purple/20 py-2.5 text-center text-sm font-semibold text-purple-light">Buddy ✓ you follow each other</p>
            : followsMe && !on ? <p className="text-center text-xs text-muted-foreground">Follows you. Follow back to become Buddies.</p>
            : on ? <p className="text-center text-xs text-muted-foreground">You'll be Buddies when they follow you back.</p> : null}
        </div>
      </div>
      {p.role !== "freestyler" && (() => { const pb = BEATS.filter((b) => isDbBeat(b) && b.producerId === p.id); return <>
        <h2 className="px-5 pb-2 pt-6 font-display text-lg font-bold lg:pt-10">Beats · {pb.length}</h2>
        {pb.length ? <div className="grid grid-cols-1 gap-2 px-4 lg:grid-cols-2">{pb.map((b) => <BeatRow key={b.id} b={b} pill noProducerLink />)}</div> : <p className="px-5 text-sm text-muted-foreground">No beats published yet.</p>}
      </>; })()}
      <h2 className="px-5 pb-2 pt-6 font-display text-lg font-bold lg:pt-10">Posts</h2>
      <p className="px-5 pb-40 text-sm text-muted-foreground">No public freestyles yet.</p>
    </Screen>
  );
}

export function UserProfile({ name }: { name: string }) {
  const s = useStore();
  if (s.real(name)) return <RealProfile name={name} />;
  return <MockUserProfile name={name} />;
}

function MockUserProfile({ name }: { name: string }) {
  const s = useStore();
  const u = userByName(name);
  const isBuddy = s.buddies.some((b) => b.name === name);
  const sessions = SAVED_SESSIONS.map((x, i) => ({ ...x, id: `${name}-${i}`, title: `${name} — session #${12 - i}`, participants: [name, ...x.participants.slice(1)] }));
  return (
    <Screen onBack={s.pop}>
      <div className="flex flex-col items-center px-5 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_220px] lg:items-center lg:gap-8">
        <div className="flex flex-col items-center lg:flex-row lg:items-center lg:gap-5">
        <Avatar name={u.name} size={92} active />
        <div className="flex flex-col items-center lg:items-start">
        <h1 className="mt-3 font-display text-2xl font-bold lg:mt-0">{u.name}</h1>
        <p className="text-sm text-muted-foreground">{u.city} · <span className="text-primary">★</span> <span className="font-semibold text-foreground">{s.userRating(name).avg.toFixed(1)}</span> avg rating</p>
        <p className="mt-2 text-center text-sm lg:text-left">{u.bio}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">{u.genres.map((g) => <Chip key={g} purple>{g}</Chip>)}</div>
        </div></div>
        <div className="mt-5 flex w-full rounded-2xl border border-border bg-surface py-3 lg:mt-0">
          <Stat v={kfmt(u.followers + (s.following.has(name) ? 1 : 0))} l="Followers" /><Stat v={u.following} l="Following" /><Stat v={u.buddies} l="Buddy" /><Stat v={`${u.hours} h`} l="Freestyle" red /><Stat v={u.sessions} l="Sessions" />
        </div>
        <div className="mt-4 flex w-full gap-2 lg:mt-0 lg:flex-col">
          <button onClick={() => s.toggleFollow(name)} className={`press flex-1 rounded-full py-3 font-semibold ${s.following.has(name) ? "bg-surface-2" : "bg-primary"}`}>{s.following.has(name) ? "Following" : "Follow"}</button>
          <button disabled={isBuddy} onClick={() => s.addBuddy(name)} className={`press flex-1 rounded-full py-3 font-semibold ${isBuddy ? "bg-purple/20 text-purple-light" : "bg-surface-2"}`}>{isBuddy ? "Buddy ✓ (mutual)" : "Add Buddy"}</button>
        </div>
      </div>
      <h2 className="px-5 pb-2 pt-6 font-display text-lg font-bold lg:pt-10">Releases</h2>
      <div className="grid grid-cols-1 gap-2 px-4 pb-40 lg:grid-cols-2 2xl:grid-cols-3">{sessions.map((x) => <SessionCard key={x.id} s={x} />)}</div>
    </Screen>
  );
}

export function ProducerProfile({ name }: { name: string }) {
  const s = useStore();
  const bare = name.replace(/^@/, "");
  if (s.real(bare)) return <RealProfile name={bare} />;
  return <MockProducerProfile name={name} />;
}

function MockProducerProfile({ name }: { name: string }) {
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
        <p className="mt-2 text-sm text-muted-foreground">Average beat rating <span className="font-display font-bold text-foreground"><span className="text-primary">★</span> {avg.toFixed(1)}</span> · {tot} ratings</p>
        <div className="mt-5 flex w-full rounded-2xl border border-border bg-surface py-3">
          <Stat v={kfmt(p.followers + (s.following.has(p.name) ? 1 : 0))} l="Followers" /><Stat v={p.following} l="Following" /><Stat v={beats.length} l="Beats" /><Stat v={kfmt(p.plays)} l="Plays" red /><Stat v={kfmt(p.uses)} l="Uses" />
        </div>
        <button onClick={() => s.toggleFollow(p.name)} className={`press mt-4 w-full rounded-full py-3 font-semibold ${s.following.has(p.name) ? "bg-surface-2" : "bg-primary"}`}>{s.following.has(p.name) ? "Following" : "Follow"}</button>
      </div>
      <h2 className="px-5 pb-2 pt-6 font-display text-lg font-bold">Top beats</h2>
      <div className="grid grid-cols-1 gap-2 px-4 lg:grid-cols-2">{beats.map((b) => <BeatRow key={b.id} b={b} pill noProducerLink />)}</div>
      <h2 className="px-5 pb-2 pt-6 font-display text-lg font-bold">Recent</h2>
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
        <p className="line-clamp-1 break-all font-semibold" title={x.title}>{x.title}</p>
        <p className="truncate text-xs text-muted-foreground">{x.visibility === "private" && <Lock className="mr-1 inline h-3 w-3 align-[-1px]" />}{x.participants.join(", ")} · {b.title}</p>
        <p className="text-[11px] text-muted-foreground">{fmt(x.secs)} · {x.date}</p>
      </button>
      <button onClick={() => s.toggleSaveSession(x.id)} aria-label="Save" className="press p-1"><Bookmark className={`h-5 w-5 ${s.savedSessions.has(x.id) ? "text-primary" : "text-muted-foreground"}`} fill={s.savedSessions.has(x.id) ? "currentColor" : "none"} /></button>
      <button onClick={() => s.toast("Session options")} aria-label="Menu" className="press p-1 text-muted-foreground"><MoreHorizontal className="h-5 w-5" /></button>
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
  const mins = Math.round(s.mySessions.reduce((a, x) => a + x.secs, 0) / 60);
  const hours = mins >= 60 ? `${Math.floor(mins / 60)} h` : `${mins} min`;
  const P = s.mode === "producer";
  const [settings, setSettings] = useState(false);
  const [roleBusy, setRoleBusy] = useState(false);
  const act = s.notifs.filter((n) => ["beat_rating", "beat_used", "saved_beat", "beat_comment"].includes(n.type)).slice(0, 12);
  const mb = s.myBeats;
  const pUses = mb.reduce((a, b) => a + beatStats(b).uses, 0);
  const pr = mb.map(s.beatRating).filter((r) => r.count);
  const pAvg = pr.reduce((a, r) => a + r.count, 0) ? pr.reduce((a, r) => a + r.avg * r.count, 0) / pr.reduce((a, r) => a + r.count, 0) : 0;
  return (
    <div className="animate-fade-up">
      <div className="flex items-center justify-end gap-2 px-5 pt-2 md:px-8 lg:pt-6">
        <ModeSwitch className="mr-auto" />
        <button onClick={() => s.push({ k: "edit" })} aria-label="Edit profile" className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><Pencil className="h-4 w-4" /></button>
        <button onClick={() => setQr(true)} aria-label="QR code" className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><QrCode className="h-5 w-5" /></button>
        <button onClick={() => setSettings(true)} aria-label="Settings" className="press grid h-10 w-10 place-items-center rounded-full bg-surface"><Settings className="h-5 w-5" /></button>
      </div>
      {settings && <Sheet onClose={() => setSettings(false)} title="Account">
        <p className="text-sm text-muted-foreground">Signed in as <span className="text-foreground">@{s.me.username}</span></p>
        <div className="mt-4 rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Account role</p>
          <p className="mt-1 font-display text-lg font-bold">{ROLE_LABEL[s.me.role ?? "freestyler"]}</p>
          {(s.me.role ?? "freestyler") !== "both" ? (
            <>
              <p className="mt-1 text-xs text-muted-foreground">{s.me.role === "producer" ? "Add Freestyler mode to join Beat Rooms and post freestyles." : "Add Producer mode to get Analytics, Publish beat and producer stats."}</p>
              <button disabled={roleBusy} onClick={async () => {
                setRoleBusy(true);
                const target = s.me.role === "producer" ? "freestyler" : "producer";
                const ok = await s.setMe({ ...s.me, role: "both" });
                setRoleBusy(false);
                if (ok) { s.setMode(target); s.toast(target === "producer" ? "Producer mode added" : "Freestyler mode added"); setSettings(false); }
                else s.toast("Couldn't change your role. Try again.");
              }} className="press glow-red mt-3 w-full rounded-full bg-primary py-3 font-semibold text-primary-foreground disabled:opacity-60">{roleBusy ? "…" : s.me.role === "producer" ? "Add Freestyler mode" : "Add Producer mode"}</button>
            </>
          ) : <p className="mt-1 text-xs text-muted-foreground">You have both modes. Use the switch at the top left of your profile. To change role, open Edit profile.</p>}
        </div>
        <PushSettings toast={s.toast} />
        <button onClick={() => { setSettings(false); s.push({ k: "edit" }); }} className="press mt-4 w-full rounded-full bg-surface-2 py-3 font-semibold">Edit profile</button>
        <button onClick={() => s.logout()} className="press mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3 font-semibold text-primary-foreground"><LogOut className="h-4 w-4" />Sign out</button>
        <p className="mt-3 text-center text-xs text-muted-foreground">Your profile, beats and follows stay saved. Sign in again anytime.</p>
      </Sheet>}
      <div className="flex flex-col items-center px-5 md:px-8 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_200px] lg:items-center lg:gap-8">
        <div className="flex flex-col items-center lg:flex-row lg:items-center lg:gap-5">
        <Avatar name={s.me.name} photo={s.me.photo} size={96} active />
        <div className="flex flex-col items-center lg:items-start">
        <h1 className="mt-3 font-display text-2xl font-bold lg:mt-0">{s.me.name}</h1>
        <p className="text-muted-foreground">@{s.me.username}</p>
        {s.me.role && <RoleBadge role={s.me.role} />}
        <p className="mt-2 text-center text-sm lg:text-left">{s.me.bio}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">{s.me.genres.map((g) => <Chip key={g} purple>{g}</Chip>)}</div>
        </div></div>
        <div className="mt-5 flex w-full rounded-2xl border border-border bg-surface py-3 lg:mt-0">
          {P ? <><Stat v={mb.length} l="Beats" /><Stat v={kfmt(pUses)} l="Uses" red /></> : <><Stat v={hours} l="Freestyle" red /><Stat v={s.mySessions.length} l="Sessions" /></>}
          <Stat v={s.myFollowers.length} l="Followers" onClick={() => s.push({ k: "follows", mode: "followers" })} />
          <Stat v={s.following.size} l="Following" onClick={() => s.push({ k: "follows", mode: "following" })} />
          {P ? <Stat v={pAvg ? pAvg.toFixed(1) : "—"} l="Rating" /> : <Stat v={s.buddies.length} l="Buddy" onClick={() => s.push({ k: "follows", mode: "buddies" })} />}
        </div>
        <button onClick={() => s.push({ k: "edit" })} className="press mt-3 w-full rounded-full bg-surface-2 py-2.5 text-sm font-semibold lg:mt-0 lg:py-3">Edit profile</button>
      </div>
      <div className="mt-5 flex border-b border-border px-5 text-sm font-semibold md:mx-8 md:px-0 lg:mt-6 lg:max-w-lg">
        {(P ? ["Beats", "Activity", "Saved"] : ["Posts", "Saved", "Downloads"]).map((l, i) => <button key={l} onClick={() => s.setProfileTab(i)} className={`flex-1 border-b-2 pb-3 ${t === i ? "border-primary text-foreground" : "border-transparent text-muted-foreground"}`}>{l}</button>)}
      </div>
      <div className="grid grid-cols-1 gap-2 p-4 md:px-8 lg:grid-cols-2 2xl:grid-cols-3 [&>p]:col-span-full">
        {P && t === 0 && (mb.length ? mb.map((b) => <BeatRow key={b.id} b={b} pill noProducerLink />) : <div className="px-1 text-sm text-muted-foreground">No beats yet. <button onClick={() => s.push({ k: "publish" })} className="font-semibold text-primary">Publish your first beat</button></div>)}
        {P && t === 1 && (act.length ? act.map((n) => <button key={n.id} onClick={() => { const to = notifTarget(n); if (to) s.push(to); }} className="press rounded-2xl border border-border bg-surface px-4 py-3 text-left text-sm">{n.body}</button>) : <p className="px-1 text-sm text-muted-foreground">No activity yet. Ratings, saves, uses and comments on your beats show up here.</p>)}
        {P && t === 2 && (savedB.length ? savedB.map((b) => <BeatRow key={b.id} b={b} pill />) : <p className="px-1 text-sm text-muted-foreground">Save a beat using the bookmark icon.</p>)}
        {!P && t === 0 && (pubs.length ? pubs.map((x) => <SessionCard key={x.id} s={x} />) : <div className="col-span-full flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">No posts yet. Save a freestyle as public and it shows up here.<button onClick={() => s.goTab("rec")} className="press rounded-full bg-primary px-5 py-2.5 font-semibold text-primary-foreground">Record a freestyle</button></div>)}
        {!P && t === 1 && (
          <>
            {privs.length > 0 && <>
              <p className="flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground lg:col-span-2"><Lock className="h-3 w-3" />Your private freestyles</p>
              {privs.map((x) => <SessionCard key={x.id} s={x} />)}
              <div className="h-2 lg:col-span-2" />
            </>}
            <p className="px-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground lg:col-span-2">Saved sessions</p>
            {savedS.length ? savedS.map((x) => <SessionCard key={x.id} s={x} />) : <p className="px-1 text-sm text-muted-foreground">No saved sessions.</p>}
            <p className="px-1 pt-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground lg:col-span-2">Favorite beats</p>
            {savedB.length ? savedB.map((b) => <BeatRow key={b.id} b={b} pill />) : <p className="px-1 text-sm text-muted-foreground">Save a beat using the bookmark icon.</p>}
          </>
        )}
        {!P && t === 2 && (dl.length ? dl.map((b) => (
          <div key={b.id}>
            <BeatRow b={b} pill />
            <p className="flex items-center gap-1 px-3 pt-1 text-[11px] text-purple-light"><Check className="h-3 w-3" />Available offline</p>
          </div>
        )) : <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground"><WifiOff className="h-6 w-6" />No downloaded beats.<br />Use the download icon on a beat.</div>)}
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
        <h2 className="font-display text-2xl font-bold">Your Beat Room</h2>
        <p className="mt-1 text-sm text-muted-foreground">Get added by your friends</p>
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
        <button onClick={s.openShare} className="press mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-surface-2 py-3.5 font-semibold"><Share2 className="h-4 w-4" />Share link</button>
        <button onClick={onClose} className="press mt-2 w-full rounded-full bg-primary py-3.5 font-semibold text-primary-foreground">Close</button>
      </div>
    </Modal>
  );
}

export function FollowsScreen({ mode }: { mode: "followers" | "following" | "buddies" }) {
  const s = useStore();
  const list = mode === "followers" ? [...s.myFollowers] : mode === "following" ? [...s.following] : s.buddies.map((b) => b.name);
  const sub = mode === "followers" ? "People who follow you." : mode === "following" ? "People you follow." : "You follow each other: you can invite each other to a Beat Room.";
  return (
    <Screen onBack={s.pop} title={mode === "followers" ? "Followers" : mode === "following" ? "Following" : "Buddy"} sub={sub}>
      <div className="px-5 pb-10 pt-3 md:grid md:grid-cols-2 md:gap-x-8">
        {list.map((n) => { const r = s.real(n); if (r) return <UserRow key={n} name={n} info={ROLE_LABEL[r.profile.role]} />; const isP = PRODUCERS.some((p) => p.name === n); const u = userByName(n); return <UserRow key={n} name={n} producer={isP} info={isP ? "Producer" : `${u.genres[0]} · ${u.city}`} />; })}
      </div>
    </Screen>
  );
}

export function EditProfile() {
  const s = useStore();
  const [m, setM] = useState(s.me);
  const field = (label: string, key: "name" | "username" | "bio" | "instagram", area?: boolean) => (
    <label className="block">
      <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{label}</span>
      {area ? <textarea value={m[key]} onChange={(e) => setM({ ...m, [key]: e.target.value })} rows={3} className="mt-1 w-full resize-none rounded-2xl bg-surface px-4 py-3 text-sm outline-none" />
        : <input value={m[key]} onChange={(e) => setM({ ...m, [key]: e.target.value })} className="mt-1 w-full rounded-2xl bg-surface px-4 py-3 text-sm outline-none" />}
    </label>
  );
  return (
    <Screen onBack={s.pop} title="Edit profile" right={<button onClick={async () => { const e = validUsername(m.username) ?? (!m.name.trim() ? "Enter a name" : null); if (e) { s.toast(e); return; } if (await s.setMe({ ...m, name: m.name.trim() })) { s.toast("Profile updated"); s.pop(); } }} className="press rounded-full bg-primary px-4 py-2 text-sm font-semibold">Save</button>}>
      <div className="space-y-4 px-5 pb-40 pt-4">
        <AvatarPicker photo={m.photo} name={m.name} onPick={(photo) => setM((x) => ({ ...x, photo }))} />
        {field("Name", "name")}{field("Username", "username")}{field("Bio", "bio", true)}
        <label className="block"><span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">City</span>
          <input value={m.city ?? ""} onChange={(e) => setM({ ...m, city: e.target.value })} className="mt-1 w-full rounded-2xl bg-surface px-4 py-3 text-sm outline-none" /></label>
        <div><span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">I use Beat Room as</span><RolePicker value={m.role ?? "freestyler"} onChange={(role) => setM({ ...m, role })} /></div>
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Favorite genres</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {GENRES.map((g) => { const on = m.genres.includes(g); return <button key={g} onClick={() => setM({ ...m, genres: on ? m.genres.filter((x) => x !== g) : [...m.genres, g] })} className={`press rounded-full border px-3 py-1.5 text-sm ${on ? "border-purple bg-purple/20 text-purple-light" : "border-border text-muted-foreground"}`}>{g}</button>; })}
          </div>
        </div>
        {field("Instagram", "instagram")}
        <DemoSwitchButton />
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
          <button onClick={() => s.toggleSaveSession(x.id)} className="press flex flex-1 items-center justify-center gap-2 rounded-full bg-surface py-3 text-sm font-semibold"><Bookmark className={`h-4 w-4 ${s.savedSessions.has(x.id) ? "text-primary" : ""}`} fill={s.savedSessions.has(x.id) ? "currentColor" : "none"} />{s.savedSessions.has(x.id) ? "Saved" : "Save"}</button>
          <button onClick={s.openShare} className="press flex flex-1 items-center justify-center gap-2 rounded-full bg-surface py-3 text-sm font-semibold"><Share2 className="h-4 w-4" />Share</button>
        </div>
        </div>
      </div>
    </Screen>
  );
}

export { durSecs };
