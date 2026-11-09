import { instagramHref, normalizeInstagram } from "./instagram";
import { useFreestylePosts } from "./freestyle-posts";
import { PostGrid, SessionMediaControls, SessionMediaVisual, useSessionMedia } from "./post-grid";
import { supabase } from "@/integrations/supabase/client";
import { isVideoMime } from "./recorder";
import { RecordingDownload } from "./recording-download";
import { notifTarget } from "./notifications";
import { PushSettings } from "./PushSettings";
import { ModeSwitch } from "./screens-producer";
import { useEffect, useRef, useState } from "react";
import { Search, QrCode, Pencil, Play, Pause, RotateCcw, RotateCw, Volume2, Bookmark, Share2, Check, Camera, Lock, TrendingUp, TrendingDown, Minus, WifiOff, MoreHorizontal, Settings, LogOut, Mic, Music2, LayoutGrid } from "lucide-react";
import { BEATS, USERS, PRODUCERS, FREESTYLER_RANKING, PRODUCER_RANKING, FOLLOWING, SAVED_SESSIONS, GENRES, userByName, producerByName, beatById, beatStats, isDbBeat, fmt, kfmt, durSecs, type Session } from "./data";
import { useStore } from "./store";
import { Button } from "@/components/ui/button";
import { ROLE_LABEL, listRelations, mutualConnections, REL_PAGE, type RelPage, type Role, type Profile } from "./social";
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
  const own = name === s.me.username;
  return (
    <div className="flex w-full items-center gap-3 py-2.5 text-left">
      <Button variant="ghost" onClick={() => s.push(producer || r?.profile.role === "producer" ? { k: "producer", name } : { k: "user", name })} className="h-auto min-w-0 flex-1 justify-start gap-3 p-0 text-left">
      <Avatar name={own ? s.me.name : r?.profile.display_name ?? name} photo={own ? s.me.photo : r?.profile.avatar_url ?? null} />
      <div className="min-w-0 flex-1"><p className="truncate font-semibold">{producer || r || own ? "@" + name : name}</p><p className="truncate text-xs text-muted-foreground">{info}</p></div>
      </Button>
      {name !== s.me.username && <FollowBtn name={name} />}
    </div>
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
      {(() => {
        const list = s.profiles.filter((p) => (rank === "f" ? p.role !== "producer" : p.role !== "freestyler")).map((p) => ({ p, n: s.real(p.username)?.followers.length ?? 0 })).sort((x, y) => y.n - x.n);
        if (!list.length) return <p className="py-6 text-center text-sm text-muted-foreground">No accounts yet.</p>;
        return list.map(({ p, n }, i) => (
          <button key={p.id} onClick={() => s.push({ k: rank === "f" ? "user" : "producer", name: p.username })} className={`flex w-full items-center gap-3 rounded-2xl p-2.5 text-left hover:bg-surface-2 ${i < 3 ? "mb-1 border bg-surface " + (i === 0 ? "border-primary" : "border-border") : ""}`}>
            <span className={`w-6 text-center font-display font-bold ${i === 0 ? "text-xl text-primary" : i < 3 ? "text-lg" : "text-muted-foreground"}`}>{i + 1}</span>
            <Avatar name={p.display_name || p.username} photo={p.avatar_url} size={38} active={i === 0} />
            <div className="min-w-0 flex-1"><p className="truncate font-semibold">@{p.username}</p><p className="truncate text-[11px] text-muted-foreground">{ROLE_LABEL[p.role]} · {n} followers</p></div>
          </button>
        ));
      })()}
    </>
  );
}

export function SearchScreen() {
  const desk = useIsDesktop();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"f" | "p" | "b" | "c">("f");
  useEffect(() => { if (desk && tab === "c") setTab("f"); }, [desk, tab]);
  const f = (x: string) => x.toLowerCase().includes(q.toLowerCase().replace("@", ""));
  const s = useStore();
  const realMatch = s.profiles.filter((p) => f(p.username) || f(p.display_name));
  const realF = realMatch.filter((p) => p.role !== "producer");
  const realP = realMatch.filter((p) => p.role !== "freestyler");
  const beats = BEATS.filter((b) => f(b.title) || f(b.producer) || f(b.genre));
  const tabs: ["f" | "p" | "b" | "c", string][] = [["f", "Freestylers"], ["p", "Producers"], ["b", "Beats"]];
  if (!desk) tabs.unshift(["c", "Top"]);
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
            {tab === "f" && <div className="md:grid md:grid-cols-2 md:gap-x-8">
              {realF.map((p) => <UserRow key={p.id} name={p.username} info={`${p.display_name} · ${ROLE_LABEL[p.role]}`} />)}</div>}
            {tab === "p" && <div className="md:grid md:grid-cols-2 md:gap-x-8">
              {realP.map((p) => <UserRow key={p.id} name={p.username} info={`${p.display_name} · ${ROLE_LABEL[p.role]}`} producer />)}</div>}
            {tab === "b" && <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">{beats.map((b) => <BeatRow key={b.id} b={b} pill />)}</div>}
            {((tab === "f" && !realF.length) || (tab === "p" && !realP.length) || (tab === "b" && !beats.length)) && <p className="py-10 text-center text-sm text-muted-foreground">No results for “{q}”</p>}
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
  return <button onClick={onClick} disabled={!onClick} className="press min-w-0 flex-1 px-1 text-center"><p className={`truncate font-display text-base font-bold tabular-nums sm:text-lg ${red ? "text-primary" : ""}`}>{v}</p><p className="truncate text-[10px] text-muted-foreground sm:text-[11px]">{l}</p></button>;
}

function RoleBadge({ role }: { role: Role }) {
  return <span className="inline-block shrink-0 rounded-full border border-purple/40 bg-purple/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-purple-light">{ROLE_LABEL[role]}</span>;
}

/** Compact freestyle-time line: "0 min freestyle", "1 min freestyle", "45 min freestyle", "6 h 20 min freestyle". */
export function fsTimeLabel(mins: number): string {
  if (mins < 60) return `${mins} min freestyle`;
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? `${h} h ${m} min freestyle` : `${h} h freestyle`;
}

/** Single Freestyler/Producer section selector used on profiles with both roles. */
function ProfileSectionTabs({ value, onChange }: { value: "f" | "p"; onChange: (v: "f" | "p") => void }) {
  return (
    <div className="mx-5 flex gap-1 rounded-full border border-border bg-surface p-1 text-sm font-semibold sm:max-w-md lg:mx-auto" role="tablist">
      <button role="tab" aria-selected={value === "f"} onClick={() => onChange("f")} className={`flex flex-1 items-center justify-center gap-2 rounded-full py-2 transition-colors duration-200 ${value === "f" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}><LayoutGrid className="h-4 w-4" />Freestyler</button>
      <button role="tab" aria-selected={value === "p"} onClick={() => onChange("p")} className={`flex flex-1 items-center justify-center gap-2 rounded-full py-2 transition-colors duration-200 ${value === "p" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}><Music2 className="h-4 w-4" />Producer</button>
    </div>
  );
}

/** Follow / Following / Buddy button with an Unfollow menu. State is relative to the signed-in visitor. */
function RelationButton({ name }: { name: string }) {
  const s = useStore();
  const on = s.following.has(name);
  const followsMe = s.myFollowers.includes(name);
  const isBuddy = on && followsMe;
  const [menu, setMenu] = useState(false);
  const label = isBuddy ? "Buddy ✓" : on ? "Following" : followsMe ? "Follow back" : "Follow";
  return (
    <>
      <button onClick={() => { if (on) setMenu(true); else s.toggleFollow(name); }} className={`press w-full rounded-full py-3 font-semibold ${on ? "bg-surface-2" : "bg-primary"}`}>{label}</button>
      {isBuddy ? <p className="rounded-full bg-purple/20 py-2.5 text-center text-sm font-semibold text-purple-light">You follow each other</p>
        : followsMe && !on ? <p className="text-center text-xs text-muted-foreground">Follows you. Follow back to become Buddies.</p>
        : on ? <p className="text-center text-xs text-muted-foreground">You'll be Buddies when they follow you back.</p> : null}
      {menu && <Sheet onClose={() => setMenu(false)} title={`@${name}`}>
        <div className="space-y-2">
          <button onClick={() => { setMenu(false); s.toggleFollow(name); }} className="press w-full rounded-2xl border border-primary/50 bg-primary/10 py-3.5 font-semibold text-primary">Unfollow</button>
          <button onClick={() => setMenu(false)} className="press w-full rounded-2xl bg-surface-2 py-3.5 font-semibold">Cancel</button>
          <p className="px-1 pt-1 text-center text-xs text-muted-foreground">Only your follow is removed. Their follow stays unchanged.</p>
        </div>
      </Sheet>}
    </>
  );
}

/** "Followed by @a, @b and N others" — people the visitor follows who follow this profile's owner. */
function FollowedBy({ ownerId, ownerName }: { ownerId: string; ownerName: string }) {
  const s = useStore();
  const [data, setData] = useState<RelPage | null>(null);
  const followingVersion = [...s.following].sort().join(",");
  useEffect(() => {
    if (!s.uid || s.uid === ownerId) { setData(null); return; }
    let off = false;
    mutualConnections(s.uid, ownerId).then((d) => { if (!off) setData(d); }).catch(() => { if (!off) setData(null); });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.uid, ownerId, followingVersion]);
  if (!data || !data.total) return null;
  const shown = data.rows.slice(0, 2).map((p) => "@" + p.username);
  const others = data.total - shown.length;
  const label = shown.length === 1 ? shown[0] : `${shown[0]}${others > 0 ? ", " : " and "}${shown[1]}`;
  return (
    <button onClick={() => s.push({ k: "follows", mode: "mutual", name: ownerName })} className="press mt-2 flex items-center gap-2 text-left">
      <span className="flex -space-x-2">{data.rows.slice(0, 3).map((p) => <Avatar key={p.id} name={p.display_name} photo={p.avatar_url} size={22} className="ring-2 ring-background" />)}</span>
      <span className="text-xs text-muted-foreground">Followed by <span className="font-semibold text-foreground">{label}</span>{others > 0 ? ` and ${others} other${others > 1 ? "s" : ""}` : ""}</span>
    </button>
  );
}

/** Profile of a real Beat Room account */
function RealProfile({ name }: { name: string }) {
  const s = useStore();
  const r = s.real(name);
  const p = r?.profile;
  const [fs, setFs] = useState<{ mins: number } | null | "err">(null);
  const [section, setSection] = useState<"f" | "p">("f");
  useEffect(() => {
    if (!p) return;
    let off = false;
    setFs(null);
    // Verified participation time, credited server-side during shared sessions (Prompt 23)
    supabase.from("profiles").select("freestyle_seconds").eq("id", p.id).maybeSingle().then(({ data, error }) => {
      if (off) return;
      if (error || !data) { setFs("err"); return; }
      setFs({ mins: Math.floor(((data as { freestyle_seconds: number | null }).freestyle_seconds ?? 0) / 60) });
    });
    return () => { off = true; };
  }, [p?.id]);
  if (!r || !p) return null;
  const beats = BEATS.filter((b) => isDbBeat(b) && b.producerId === p.id);
  const both = p.role === "both";
  const showBeats = p.role === "producer" || (both && section === "p");
  const showPosts = p.role === "freestyler" || (both && section === "f");
  return (
    <Screen onBack={s.pop}>
      <div className="px-5 md:px-8">
        <div className="mx-auto flex max-w-3xl items-center gap-4">
          <Avatar name={p.display_name} photo={p.avatar_url} size={84} active className="shrink-0" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-xl font-bold leading-tight tracking-tight" title={p.display_name}>{p.display_name}</h1>
            <p className="truncate text-sm text-muted-foreground" title={`@${p.username}`}>@{p.username}{p.city ? ` · ${p.city}` : ""}</p>
            <div className="mt-2 flex rounded-2xl border border-border bg-surface py-2">
              <Stat v={r.followers.length} l="Followers" onClick={() => s.push({ k: "follows", mode: "followers", name })} />
              <Stat v={r.following.length} l="Following" onClick={() => s.push({ k: "follows", mode: "following", name })} />
              <Stat v={r.buddies.length} l="Buddies" onClick={() => s.push({ k: "follows", mode: "buddies", name })} />
            </div>
          </div>
        </div>
        <div className="mx-auto mt-3 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <RoleBadge role={p.role} />
            {(() => { const ig = normalizeInstagram(p.instagram); return ig ? (
              <a href={instagramHref(ig)} target="_blank" rel="noopener noreferrer" className="press inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>
                @{ig}
              </a>) : null; })()}
          </div>
          {p.bio && <p className="mt-2 line-clamp-3 whitespace-pre-line break-words text-sm leading-relaxed text-foreground/90" title={p.bio}>{p.bio}</p>}
          {fs === "err"
            ? <p className="mt-2 text-xs text-muted-foreground">Freestyle time unavailable</p>
            : fs && <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Mic className="h-3.5 w-3.5 text-primary" />{fsTimeLabel(fs.mins)}</p>}
          <FollowedBy ownerId={p.id} ownerName={p.username} />
          <div className="mt-3 flex flex-col gap-2 sm:max-w-xs">
            <RelationButton name={name} />
          </div>
        </div>
      </div>
      {both && <div className="pt-6 lg:pt-8"><ProfileSectionTabs value={section} onChange={setSection} /></div>}
      {showBeats && <>
        <h2 className="px-5 pb-2 pt-6 font-display text-lg font-bold lg:pt-8">Beats · {beats.length}</h2>
        {beats.length ? <div className="grid grid-cols-1 gap-2 px-4 lg:grid-cols-2">{beats.map((b) => <BeatRow key={b.id} b={b} pill noProducerLink />)}</div> : <p className="px-5 text-sm text-muted-foreground">No beats published yet.</p>}
      </>}
      {showPosts && <>
        <h2 className="px-5 pb-2 pt-6 font-display text-lg font-bold lg:pt-8">Posts</h2>
        <div className="mx-auto max-w-3xl px-4 md:px-8 lg:px-0"><PostGrid authorId={p.id} authorName={p.username} /></div>
      </>}
      <div className="pb-40" />
    </Screen>
  );
}

export function UserProfile({ name }: { name: string }) {
  const s = useStore();
  if (name === s.me.username) return <Screen onBack={s.pop}><ProfileScreen /></Screen>;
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

/** The same persistent public collection is used by Home and visiting an author profile. */
export function FreestylePosts({ author }: { author?: string }) {
  const s = useStore();
  const q = useFreestylePosts(s.uid, author);
  const posts = [...new Map((q.data?.pages.flat() ?? []).map((x) => [x.id, x])).values()];
  return <div data-freestyle-posts className="space-y-3">
    {q.isPending && <p role="status" className="text-sm text-muted-foreground">Loading freestyles…</p>}
    {q.isError && <div role="alert"><p className="text-sm text-muted-foreground">Couldn't load freestyles.</p><Button variant="ghost" onClick={() => void q.refetch()}>Try again</Button></div>}
    {!q.isPending && !q.isError && !posts.length && <p className="text-sm text-muted-foreground">No public freestyles yet.</p>}
    <div className="grid gap-3 md:grid-cols-2">{posts.map((x) => <div key={x.id} data-post-id={x.id}><SessionCard s={x} /></div>)}</div>
    {q.hasNextPage && <Button variant="outline" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{q.isFetchingNextPage ? "Loading…" : "Load more"}</Button>}
  </div>;
}

export function SessionCard({ s: x }: { s: Session }) {
  const s = useStore();
  const b = BEATS.find((b) => b.id === x.beat) ?? { id: "missing", title: "Beat unavailable", producer: "", bpm: 0, genre: "", mood: "", duration: "0:00" };
  const author = x.ownerId === s.uid ? { username: s.me.username, display_name: s.me.name, avatar_url: s.me.photo } : s.profiles.find((p) => p.id === x.ownerId);
  const mine = s.mySessions.some((z) => z.id === x.id);
  const isSaved = s.savedSessions.has(x.id);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex min-w-0 max-w-full items-center gap-3 rounded-2xl border border-border bg-surface p-2 pr-3">
      <button onClick={() => s.push({ k: "session", s: x })} className="press relative">{author ? <Avatar name={author.display_name} photo={author.avatar_url} size={56} /> : <Cover index={beatIdx(b) + 3} title={b.title} size={56} />}<span className="absolute inset-0 grid place-items-center"><Play className="h-5 w-5" fill="currentColor" /></span></button>
      <button onClick={() => s.push({ k: "session", s: x })} className="min-w-0 flex-1 text-left">
        <p className="line-clamp-1 break-all font-semibold" title={x.title}>{x.title}</p>
        <p className="truncate text-xs text-muted-foreground">{x.visibility === "private" && <Lock className="mr-1 inline h-3 w-3 align-[-1px]" />}{author ? `@${author.username} · ` : ""}{isVideoMime(x.mime) ? "Video" : "Audio"}{x.participants.length > 1 ? ` · ${x.participants.join(", ")}` : ""} · {b.title}</p>
        <p className="text-[11px] text-muted-foreground">{fmt(x.secs)} · {x.date}</p>
      </button>
      <button onClick={() => s.toggleSaveSession(x.id)} aria-label="Save" className="press p-1"><Bookmark className={`h-5 w-5 ${s.savedSessions.has(x.id) ? "text-primary" : "text-muted-foreground"}`} fill={s.savedSessions.has(x.id) ? "currentColor" : "none"} /></button>
      <RecordingDownload recording={x} compact />
      <button onClick={() => setMenu(true)} aria-label="Menu" className="press p-1 text-muted-foreground"><MoreHorizontal className="h-5 w-5" /></button>
      {menu && <Sheet onClose={() => setMenu(false)} title={x.title}>
        <div className="space-y-2">
          <button onClick={() => { setMenu(false); s.push({ k: "session", s: x }); }} className="press w-full rounded-2xl bg-surface-2 py-3.5 font-semibold">Open</button>
          {isSaved && <button onClick={() => { s.toggleSaveSession(x.id); setMenu(false); s.toast("Removed from Saved"); }} className="press w-full rounded-2xl bg-surface-2 py-3.5 font-semibold">Remove from Saved</button>}
          {mine && <button onClick={() => { setMenu(false); setConfirm(true); }} className="press w-full rounded-2xl border border-primary/50 bg-primary/10 py-3.5 font-semibold text-primary">Delete permanently</button>}
          {!mine && <p className="px-1 pt-1 text-center text-xs text-muted-foreground">Only the person who saved this freestyle can delete it.</p>}
        </div>
      </Sheet>}
      {confirm && <Modal onClose={() => !busy && setConfirm(false)}>
        <h2 className="font-display text-xl font-bold">Delete this freestyle?</h2>
        <p className="mt-2 text-sm text-muted-foreground">The post and its recording will be removed from your profile and from public feeds. This can't be undone.</p>
        <div className="mt-5 flex gap-2">
          <button disabled={busy} onClick={() => setConfirm(false)} className="press flex-1 rounded-full bg-surface-2 py-3.5 font-semibold">Cancel</button>
          <button disabled={busy} onClick={async () => { setBusy(true); const ok = await s.deleteSession(x.id); setBusy(false); if (ok) setConfirm(false); }} className="press flex-1 rounded-full bg-primary py-3.5 font-semibold text-primary-foreground disabled:opacity-60">{busy ? "Deleting…" : "Delete"}</button>
        </div>
      </Modal>}
    </div>
  );
}

export function ProfileScreen() {
  const s = useStore();
  const [qr, setQr] = useState(false);
  // Downloads stays selected when returning to Freestyler; Producer uses Saved instead.
  const t = s.mode === "producer" ? Math.min(s.profileTab, 1) : s.profileTab;
  const pubs = s.mySessions.filter((x) => x.visibility === "public");
  const privs = s.mySessions.filter((x) => x.visibility === "private");
  const allSessions = [...pubs, ...SAVED_SESSIONS];
  const savedS = allSessions.filter((x) => s.savedSessions.has(x.id));
  const savedB = BEATS.filter((b) => s.saved.has(b.id));
  const dl = BEATS.filter((b) => s.downloads.has(b.id));
  // Verified participation time from the backend total; null while loading, "err" on failure (never shown as 0)
  const [myFs, setMyFs] = useState<{ mins: number } | null | "err">(null);
  useEffect(() => {
    if (!s.uid) return;
    let off = false;
    supabase.from("profiles").select("freestyle_seconds").eq("id", s.uid).maybeSingle().then(({ data, error }) => {
      if (off) return;
      if (error || !data) { setMyFs("err"); return; }
      setMyFs({ mins: Math.floor(((data as { freestyle_seconds: number | null }).freestyle_seconds ?? 0) / 60) });
    });
    return () => { off = true; };
  }, [s.uid]);
  const mins = myFs && myFs !== "err" ? myFs.mins : 0;
  const P = s.mode === "producer";
  const profileRef = useRef<HTMLDivElement>(null);
  const previousMode = useRef(s.mode);
  useEffect(() => {
    if (previousMode.current === s.mode) return;
    previousMode.current = s.mode;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animations = Array.from(profileRef.current?.querySelectorAll<HTMLElement>("[data-profile-mode-content]") ?? []).map((element) =>
      element.animate(
        [{ opacity: 0.65, transform: "translateY(5px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      ),
    );
    return () => animations.forEach((animation) => animation.cancel());
  }, [s.mode]);
  const [settings, setSettings] = useState(false);
  const [roleBusy, setRoleBusy] = useState(false);
  const mb = s.myBeats;
  const pUses = mb.reduce((a, b) => a + beatStats(b).uses, 0);
  const pr = mb.map(s.beatRating).filter((r) => r.count);
  const pAvg = pr.reduce((a, r) => a + r.count, 0) ? pr.reduce((a, r) => a + r.avg * r.count, 0) / pr.reduce((a, r) => a + r.count, 0) : 0;
  return (
    <div ref={profileRef} className="animate-fade-up" data-profile-mode={s.mode}>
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
      <div className="px-5 md:px-8">
        <section className="relative mx-auto mt-3 max-w-5xl overflow-hidden rounded-3xl border border-border bg-surface">
          <div aria-hidden className="h-24 bg-[radial-gradient(120%_140%_at_0%_0%,color-mix(in_oklab,var(--primary)_45%,transparent),transparent_60%),radial-gradient(120%_140%_at_100%_0%,color-mix(in_oklab,var(--purple)_50%,transparent),transparent_60%)] md:h-28" />
          <div className="-mt-12 px-5 pb-5 md:px-7">
            <div className="flex items-end gap-4">
              <div data-profile-mode-content className={`shrink-0 rounded-full border-4 border-surface ring-2 transition-[box-shadow] duration-300 motion-reduce:transition-none ${P ? "ring-purple" : "ring-primary"}`}><Avatar name={s.me.name} photo={s.me.photo} size={92} active /></div>
              <div className="min-w-0 flex-1 pb-1">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <h1 className="min-w-0 truncate font-display text-2xl font-bold leading-tight tracking-tight">{s.me.name}</h1>
                  {s.me.role && <span data-profile-mode-content><RoleBadge role={s.mode} /></span>}
                </div>
                <p className="truncate text-sm text-muted-foreground">@{s.me.username}</p>
              </div>
              <button onClick={() => s.push({ k: "edit" })} className="press mb-1 hidden shrink-0 rounded-full bg-surface-2 px-4 py-2 text-sm font-semibold sm:block">Edit profile</button>
            </div>
            {s.me.bio && <p className="mt-3 line-clamp-3 max-w-2xl whitespace-pre-line break-words text-[15px] leading-relaxed text-foreground/90" title={s.me.bio}>{s.me.bio}</p>}
            {!P && <p data-profile-mode-content className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Mic className="h-3.5 w-3.5 text-primary" />{fsTimeLabel(mins)}</p>}
            <div data-profile-mode-content className={`mt-4 grid ${P ? "grid-cols-6" : "grid-cols-3"} divide-x divide-border rounded-2xl bg-background/60 py-2.5`}>
              {P && <><Stat v={mb.length} l="Beats" /><Stat v={kfmt(pUses)} l="Uses" red /></>}
              <Stat v={s.myFollowers.length} l="Followers" onClick={() => s.push({ k: "follows", mode: "followers" })} />
              <Stat v={s.following.size} l="Following" onClick={() => s.push({ k: "follows", mode: "following" })} />
              <Stat v={new Set(s.buddies.map((b) => b.name)).size} l="Buddies" onClick={() => s.push({ k: "follows", mode: "buddies" })} />
              {P && <Stat v={pAvg ? pAvg.toFixed(1) : "—"} l="Rating" />}
            </div>
            <button onClick={() => s.push({ k: "edit" })} className="press mt-3 w-full rounded-full bg-surface-2 py-2.5 text-sm font-semibold sm:hidden">Edit profile</button>
          </div>
        </section>
      </div>
      <div className="mx-auto mt-5 max-w-5xl px-5 md:px-8">
        <div data-profile-mode-content className="flex gap-1 rounded-full border border-border bg-surface p-1 text-sm font-semibold sm:max-w-md">
          {(P ? ["Beats", "Saved"] : ["Posts", "Saved", "Downloads"]).map((l, i) => <button key={l} onClick={() => s.setProfileTab(i)} className={`flex-1 rounded-full py-2 transition-colors duration-200 ${t === i ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>{l}</button>)}
        </div>
      </div>
      <div data-profile-mode-content className="mx-auto grid max-w-5xl grid-cols-1 gap-2 p-4 md:px-8 lg:grid-cols-2 [&>p]:col-span-full">
        {P && t === 0 && (mb.length ? mb.map((b) => <BeatRow key={b.id} b={b} pill noProducerLink />) : <div className="px-1 text-sm text-muted-foreground">No beats yet. <button onClick={() => s.push({ k: "publish" })} className="font-semibold text-primary">Publish your first beat</button></div>)}
        {P && t === 1 && (savedB.length ? savedB.map((b) => <BeatRow key={b.id} b={b} pill />) : <p className="px-1 text-sm text-muted-foreground">Save a beat using the bookmark icon.</p>)}
        {!P && t === 0 && (pubs.length ? <div className="col-span-full"><PostGrid authorId={s.uid ?? ""} authorName={s.me.username} /></div> : <div className="col-span-full flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">No posts yet. Save a freestyle as public and it shows up here.<button onClick={() => s.goTab("rec")} className="press rounded-full bg-primary px-5 py-2.5 font-semibold text-primary-foreground">Record a freestyle</button></div>)}
        {!P && t === 1 && (
          <>
            {privs.length > 0 && <>
              <p className="flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground lg:col-span-2"><Lock className="h-3 w-3" />Your private freestyles</p>
              {privs.map((x) => <SessionCard key={x.id} s={x} />)}
              <div className="h-2 lg:col-span-2" />
            </>}
            <p className="flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-widest text-primary lg:col-span-2"><Mic className="h-3.5 w-3.5" />Saved freestyles</p>
            {savedS.length ? savedS.map((x) => <SessionCard key={x.id} s={x} />) : <p className="px-1 text-sm text-muted-foreground">No saved freestyles.</p>}
            <p className="flex items-center gap-1.5 px-1 pt-4 text-xs font-semibold uppercase tracking-widest text-purple-light lg:col-span-2"><Music2 className="h-3.5 w-3.5" />Saved beats</p>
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

export function FollowsScreen({ mode, name }: { mode: "followers" | "following" | "buddies" | "mutual"; name?: string | undefined }) {
  const s = useStore();
  const ownerId = name ? s.real(name)?.profile.id : s.uid;
  const [rows, setRows] = useState<Profile[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "err" | "ok">("loading");
  const [more, setMore] = useState(false);
  const req = useRef(0);
  const load = async (page: number) => {
    if (!ownerId) return;
    const token = ++req.current;
    if (page === 0) setState("loading"); else setMore(true);
    try {
      const d = mode === "mutual"
        ? (s.uid && ownerId !== s.uid ? await mutualConnections(s.uid, ownerId) : { rows: [], total: 0 })
        : await listRelations(ownerId, mode, page);
      if (token !== req.current) return; // a newer profile/mode superseded this response
      setRows((r) => (page === 0 ? d.rows : [...r, ...d.rows.filter((x) => !r.some((y) => y.id === x.id))]));
      setTotal(d.total);
      setState("ok");
    } catch {
      if (token !== req.current) return;
      setState("err");
    } finally {
      if (token === req.current) setMore(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setRows([]); setTotal(null); void load(0); }, [ownerId, mode, s.uid]);
  const title = mode === "followers" ? "Followers" : mode === "following" ? "Following" : mode === "buddies" ? "Buddies" : "Followed by";
  const sub = mode === "mutual" ? `People you follow who follow @${name}.`
    : name ? `@${name}${total !== null ? ` · ${total}` : ""}`
    : mode === "followers" ? "People who follow you." : mode === "following" ? "People you follow." : "You follow each other: you can invite each other to a Beat Room.";
  const empty = mode === "followers" ? "No followers yet." : mode === "following" ? "Not following anyone yet." : mode === "buddies" ? "No Buddies yet. When you follow each other, they show up here." : "No mutual connections yet.";
  const hasMore = total !== null && rows.length < total;
  return (
    <Screen onBack={s.pop} title={title} sub={sub}>
      <div className="px-5 pb-10 pt-3 md:grid md:grid-cols-2 md:gap-x-8">
        {state === "loading" && <p role="status" className="py-6 text-sm text-muted-foreground">Loading…</p>}
        {state === "err" && <div role="alert" className="py-6"><p className="text-sm text-muted-foreground">Couldn't load this list.</p><Button variant="ghost" onClick={() => void load(0)}>Try again</Button></div>}
        {state === "ok" && !rows.length && <p className="py-6 text-sm text-muted-foreground">{empty}</p>}
        {rows.map((p) => <UserRow key={p.id} name={p.username} info={`${p.display_name} · ${ROLE_LABEL[p.role]}`} />)}
      </div>
      {hasMore && <div className="px-5 pb-10"><Button variant="outline" disabled={more} onClick={() => void load(Math.floor(rows.length / REL_PAGE))}>{more ? "Loading…" : `Load more (${rows.length} of ${total})`}</Button></div>}
    </Screen>
  );
}

export function EditProfile() {
  const s = useStore();
  const [m, setM] = useState(s.me);
  const field = (label: string, key: "name" | "username" | "bio" | "instagram", area?: boolean) => (
    <label className="block">
      <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{label}</span>
      {area ? <textarea value={m[key]} onChange={(e) => setM({ ...m, [key]: e.target.value })} rows={3} className="mt-1 w-full min-w-0 max-w-full resize-none rounded-2xl bg-surface px-4 py-3 text-base outline-none" />
        : <input value={m[key]} onChange={(e) => setM({ ...m, [key]: e.target.value })} className="mt-1 w-full min-w-0 max-w-full rounded-2xl bg-surface px-4 py-3 text-base outline-none" />}
    </label>
  );
  return (
    <Screen keyboardSafe onBack={s.pop} title="Edit profile" right={<button onClick={async () => { const ig = normalizeInstagram(m.instagram); const e = validUsername(m.username) ?? (!m.name.trim() ? "Enter a name" : null) ?? (m.instagram.trim() && !ig ? "Invalid Instagram username" : null); if (e) { s.toast(e); return; } if (await s.setMe({ ...m, name: m.name.trim(), instagram: ig })) { s.toast("Profile updated"); s.pop(); } }} className="press rounded-full bg-primary px-4 py-2 text-sm font-semibold">Save</button>}>
      <div className="space-y-4 px-5 pb-40 pt-4">
        <AvatarPicker photo={m.photo} name={m.name} onPick={(photo) => setM((x) => ({ ...x, photo }))} />
        {field("Name", "name")}{field("Username", "username")}{field("Bio", "bio", true)}
        {m.bio.trim() && <div className="rounded-2xl border border-border bg-surface/50 px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Preview · shown in up to 3 lines</p>
          <p className="mt-1 line-clamp-3 whitespace-pre-line break-words text-sm leading-relaxed text-foreground/90">{m.bio}</p>
        </div>}
        <label className="block"><span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">City</span>
          <input value={m.city ?? ""} onChange={(e) => setM({ ...m, city: e.target.value })} className="mt-1 w-full min-w-0 max-w-full rounded-2xl bg-surface px-4 py-3 text-base outline-none" /></label>
        <div><span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">I use Beat Room as</span><RolePicker value={m.role ?? "freestyler"} onChange={(role) => setM({ ...m, role })} /></div>
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Favorite genres</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {GENRES.map((g) => { const on = m.genres.includes(g); return <button key={g} onClick={() => setM({ ...m, genres: on ? m.genres.filter((x) => x !== g) : [...m.genres, g] })} className={`press rounded-full border px-3 py-1.5 text-sm ${on ? "border-purple bg-purple/20 text-purple-light" : "border-border text-muted-foreground"}`}>{g}</button>; })}
          </div>
        </div>
        {field("Instagram Username", "instagram")}
      </div>
    </Screen>
  );
}

export function SessionPlayer({ s: initial }: { s: Session }) {
  const [x, setRecording] = useState(initial);
  const s = useStore();
  const b = BEATS.find((b) => b.id === x.beat);
  const author = x.ownerId === s.uid ? { username: s.me.username, display_name: s.me.name, avatar_url: s.me.photo } : s.profiles.find((p) => p.id === x.ownerId);
  const desk = useIsDesktop();
  const ref = useRef<HTMLVideoElement>(null);
  const isVid = isVideoMime(x.mime);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(x.secs);
  const [on, setOn] = useState(false);
  const [vol, setVol] = useState(80);
  const [drag, setDrag] = useState<number | null>(null);
  const [st, setSt] = useState<"loading" | "ready" | "none" | "error">(x.audioPath ? "loading" : "none");
  useEffect(() => { s.setPlaying(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [attempt, setAttempt] = useState(0);
  const renewed = useRef(false);
  const resumeAt = useRef(0);
  const loadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let off = false;
    setSt("loading"); setOn(false);
    const a = ref.current;
    const timer = setTimeout(() => { if (!off) setSt("error"); }, 20000);
    loadTimer.current = timer;
    void (async () => {
      const { data, error } = await supabase.from("freestyles").select(FREESTYLE_COLUMNS).eq("id", initial.id).maybeSingle();
      if (off) return;
      if (error || !data?.audio_path) { setSt("error"); clearTimeout(timer); return; }
      const current = toSession(data as FreestyleRecord); setRecording(current);
      const url = await recordingUrl(data.audio_path);
      if (off) return;
      if (!url || !a) { setSt("error"); clearTimeout(timer); return; }
      a.src = url; a.load();
    })().catch(() => { if (!off) { setSt("error"); clearTimeout(timer); } });
    return () => { off = true; clearTimeout(timer); if (a) { a.pause(); a.removeAttribute("src"); a.load(); } };
  }, [initial.id, attempt]);
  useEffect(() => { if (ref.current) ref.current.volume = vol / 100; }, [vol]);
  // Browser-recorded WebM has no duration header: probe the end once so seeking works everywhere
  const onMeta = (a: HTMLMediaElement) => {
    if (loadTimer.current) clearTimeout(loadTimer.current);
    if (Number.isFinite(a.duration) && a.duration > 0) { setDur(a.duration); if (resumeAt.current > 0) a.currentTime = Math.min(resumeAt.current, a.duration - .05); setSt("ready"); return; }
    const fix = () => { a.removeEventListener("timeupdate", fix); if (Number.isFinite(a.duration) && a.duration > 0) setDur(a.duration); a.currentTime = 0; setSt("ready"); };
    a.addEventListener("timeupdate", fix); a.currentTime = 1e7;
  };
  const toggle = () => { const a = ref.current; if (!a || st !== "ready") return; if (a.paused) void a.play().catch(() => setSt("error")); else a.pause(); };
  const seekTo = (v: number) => { const a = ref.current; if (!a || st !== "ready") return; const to = Math.max(0, Math.min(dur - 0.05, v)); a.currentTime = to; setT(to); };
  const shown = drag ?? t;
  const pct = dur ? Math.min(100, (shown / dur) * 100) : 0;
  const media = { ref, preload: "auto", playsInline: true, onLoadedMetadata: (e: React.SyntheticEvent<HTMLVideoElement>) => onMeta(e.currentTarget), onDurationChange: (e: React.SyntheticEvent<HTMLVideoElement>) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setDur(d); },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLVideoElement>) => setT(e.currentTarget.currentTime), onPlay: (e: React.SyntheticEvent<HTMLVideoElement>) => { document.querySelectorAll("audio,video").forEach((node) => { if (node instanceof HTMLMediaElement && node !== e.currentTarget) node.pause(); }); setOn(true); }, onPause: () => setOn(false), onEnded: () => setOn(false), onError: () => { setOn(false); if (!renewed.current) { renewed.current = true; resumeAt.current = ref.current?.currentTime ?? 0; setAttempt((n) => n + 1); } else setSt("error"); } };
  return (
    <Screen onBack={s.pop}>
      {!isVid && <audio {...media} ref={ref as unknown as React.Ref<HTMLAudioElement>} className="hidden" />}
      <div className="flex flex-col items-center px-6 pb-40 pt-2 lg:mx-auto lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-center lg:gap-12 lg:pt-8">
        <div className="flex w-full flex-col items-center">{isVid ? (
          <video {...media} onClick={toggle} className="aspect-[9/16] max-h-[60dvh] w-auto max-w-full rounded-3xl bg-surface object-contain" />
        ) : <div className="relative">
          <Cover index={b ? beatIdx(b) + 3 : 0} title={b?.title ?? x.title} size={desk ? 380 : 260} rounded="rounded-3xl" big />
          <div className="absolute inset-x-0 bottom-4 flex justify-center"><Wave playing={on} bars={24} tall={32} /></div>
        </div>}
        <h1 className="mt-6 max-w-full break-words text-center font-display text-2xl font-bold">{x.title}</h1>
        <p className="mt-1 flex items-center justify-center gap-2 text-center text-sm text-muted-foreground">{author && <><Avatar name={author.display_name} photo={author.avatar_url} size={28} />@{author.username}</>}{x.participants.length > 1 && ` · ${x.participants.join(", ")}`}</p>
        </div><div className="flex w-full flex-col items-center">
        <p className="mt-1 text-xs text-muted-foreground">{b ? <>{b.title} — <button onClick={() => s.push({ k: "producer", name: b.producer.replace(/^@/, "") })} className="underline">{b.producer}</button></> : "Beat unavailable"} · {x.date}</p>
        {st === "none" || st === "error" ? (
          <div className="mt-7 text-center"><p role="alert" className="text-sm text-muted-foreground">This freestyle is unavailable or couldn’t be loaded.</p><Button variant="outline" className="mt-3" onClick={() => { renewed.current = false; setAttempt((n) => n + 1); }}>Try again</Button></div>
        ) : (<>
        <div className="relative mt-7 h-6 w-full">
          <div className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-full bg-surface-2" />
          <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary" style={{ width: `${pct}%` }} />
          <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground" style={{ left: `${pct}%` }} />
          <input type="range" aria-label="Seek" min={0} max={Math.max(1, dur)} step={0.1} value={shown} disabled={st !== "ready"}
            onChange={(e) => setDrag(Number(e.target.value))} onPointerUp={() => { if (drag !== null) { seekTo(drag); setDrag(null); } }} onKeyUp={() => { if (drag !== null) { seekTo(drag); setDrag(null); } }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </div>
        <div className="flex w-full justify-between text-xs tabular-nums text-muted-foreground"><span>{fmt(Math.floor(shown))}</span><span>{fmt(Math.round(dur))}</span></div>
        <div className="mt-4 flex items-center gap-8">
          <button aria-label="Back 10 seconds" onClick={() => seekTo(t - 10)} className="press relative grid place-items-center"><RotateCcw className="h-7 w-7" /><span className="absolute text-[9px] font-bold">10</span></button>
          <button aria-label={on ? "Pause" : "Play"} disabled={st !== "ready"} onClick={toggle} className="press grid h-16 w-16 place-items-center rounded-full bg-primary disabled:opacity-50">{on ? <Pause className="h-7 w-7" fill="currentColor" /> : <Play className="h-7 w-7 translate-x-0.5" fill="currentColor" />}</button>
          <button aria-label="Forward 10 seconds" onClick={() => seekTo(t + 10)} className="press relative grid place-items-center"><RotateCw className="h-7 w-7" /><span className="absolute text-[9px] font-bold">10</span></button>
        </div>
        {st === "loading" && <p className="mt-2 text-xs text-muted-foreground">Loading recording…</p>}
        <div className="mt-6 flex w-full items-center gap-3"><Volume2 className="h-5 w-5 text-muted-foreground" /><input type="range" value={vol} onChange={(e) => setVol(Number(e.target.value))} className="flex-1 accent-[var(--purple)]" /></div>
        </>)}
        <div className="mt-5 flex w-full gap-2">
          <RecordingDownload recording={x} />
          <button onClick={() => s.toggleSaveSession(x.id)} className="press flex flex-1 items-center justify-center gap-2 rounded-full bg-surface py-3 text-sm font-semibold"><Bookmark className={`h-4 w-4 ${s.savedSessions.has(x.id) ? "text-primary" : ""}`} fill={s.savedSessions.has(x.id) ? "currentColor" : "none"} />{s.savedSessions.has(x.id) ? "Saved" : "Save"}</button>
          <button onClick={s.openShare} className="press flex flex-1 items-center justify-center gap-2 rounded-full bg-surface py-3 text-sm font-semibold"><Share2 className="h-4 w-4" />Share</button>
        </div>
        </div>
      </div>
    </Screen>
  );
}

export { durSecs };
