import { resolveCover, validCover } from "./freestyle-cover";
import { WatchScreen } from "./screens-watch";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Home, Library, Search, User, X, Link2, Mail, MessageCircle, Send, Instagram, Copy, Smartphone } from "lucide-react";
import { audioUrl, uploadAudio, AUDIO_BUCKET, beatUploadReceipt, forgetBeatUpload, verifyBeatUpload } from "./audio";
import { baseRating, BEATS, genresOf, isDbBeat, registerBeats, type Beat, type Session, type BeatRatingRec, type UserRatingRec } from "./data";
import { nextShuffled } from "./genre-shuffle";
import { StoreCtx, type Scr, type Store, type Tab, type Me, type Buddy, type Mode } from "./store";
import { Logo, Cover, Wave, PlayBtn, Sheet, beatIdx } from "./ui";
import { HomeScreen, GenreScreen, PlaylistScreen, NotificationsScreen, LivesScreen, LiveScreen } from "./screens-home";
import { SearchScreen, ProfileScreen, UserProfile, ProducerProfile, FollowsScreen, EditProfile, SessionPlayer } from "./screens-social";
import { PostFeedScreen } from "./post-grid";
import { FreelsScreen } from "./freels-player";
import { captionHashtags, cleanCaption, resolvePreviewStart } from "./freels";
import { parseWordCues } from "./word-prompt";
import { RecScreen } from "./screens-rec";
import { SoloRecordingScreen, SoloReviewScreen, SoloSessionScreen } from "./solo-recording-screen";
import { SoloRecordProvider } from "./solo-record-state";
import { loadNotifications, markRead, subscribeNotifications, type Notif } from "./notifications";
import { parseNotificationGo } from "@/lib/notification-target";
import { profileFromPath, profileShareUrl } from "./profile-link";
import { FullPlayer } from "./screens-player";
import { ProducerHome, AnalyticsScreen, PublishScreen, BeatDetail, BeatLivesScreen } from "./screens-producer";
import { BarChart3 } from "lucide-react";
import { BeatLibrary } from "./beat-library";
import { Onboarding, AuthScreen } from "./screens-auth";
import { supabase } from "@/integrations/supabase/client";
import { DmUnreadSync, claimAlert } from "./dm-unread";
import { accountReadGate } from "./account-request";
import { MessagesScreen, ChatScreen, clearDmDrafts } from "./dm";
import { GroupChatScreen, NewGroupScreen } from "./group-chat";
import { CloseFriendsScreen } from "./close-friends";
import { StoryCreateScreen } from "./story-create";
import { loadSocial, countsFor, type Profile, type Follow } from "./social";
import { useLobby } from "./realtime";
import { InviteScreen, respondInvite } from "./invite";
import { syncPush, detachPush } from "./push";
import { beatById } from "./data";
import { Avatar } from "./ui";
import { enhanceBeat, REC_BUCKET } from "./recorder";
import { setNowPlaying, setPlaybackState, setPosition, setHandlers } from "./media-session";
import { RoomChooser, BuddiesScreen, Preflight, RandomScreen, WaitingScreen, CallScreen, EndScreen } from "./screens-room";
import { replaceSessionRating } from "./session-recordings";
import { FREESTYLE_COLUMNS, persistFreestyle, toSession, type FreestyleRecord } from "./freestyle-record";
import { POST_QUERY, useQueryClient } from "./freestyle-posts";
import { useAppSwipes } from "./app-swipes";

const FULLSCREEN = ["preflight", "random", "waiting", "call", "end", "buddies", "live", "watch", "player", "solo-recording", "solo-review", "solo-session", "story-create", "freels"];

const mmssT = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
/** In-flight follow/unfollow targets: one request per pair, so double taps and retries never duplicate a relation. */
const followLock = new Set<string>();

export default function BeatRoomApp() {
  const queryClient = useQueryClient();
  const [splash, setSplash] = useState<"on" | "fade" | "done">("on");
  const [tab, setTab] = useState<Tab>("home");
  const tabTrail = useRef<Tab[]>([]);
  const tabRef = useRef(tab); tabRef.current = tab;
  const [profileTab, setProfileTab] = useState(0);
  const [stack, setStack] = useState<Scr[]>([]);
  const stackRef = useRef<Scr[]>([]); stackRef.current = stack;
  const toastRef = useRef<(m: string) => void>(() => {});
  const [current, setCurrent] = useState<Beat | null>(null);
  const [playing, setPlaying] = useState(false);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [downloads, setDownloads] = useState<Set<string>>(new Set());
  const [downloading, setDownloading] = useState<string | null>(null);
  const [savedSessions, setSavedSessions] = useState<Set<string>>(new Set());
  const [following, setFollowing] = useState<Set<string>>(new Set());
  const [buddies, setBuddies] = useState<Buddy[]>([]);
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

  const [uid, setUid] = useState<string | null | undefined>(undefined);
  const activeAccount = useRef(uid);
  activeAccount.current = uid;
  const accountReads = useRef(accountReadGate());
  const dmAccount = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (dmAccount.current !== undefined && dmAccount.current !== uid) {
      clearDmDrafts();
      queryClient.cancelQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("stor") });
      queryClient.removeQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("stor") });
      queryClient.cancelQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("close-friends") });
      queryClient.removeQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("close-friends") });
      queryClient.removeQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("dm-") });
      setStack((screens) => screens.filter((screen) => screen.k !== "chat" && screen.k !== "messages" && screen.k !== "group" && screen.k !== "new-group" && screen.k !== "close-friends" && screen.k !== "story-create"));
    }
    dmAccount.current = uid;
  }, [uid, queryClient]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [follows, setFollows] = useState<Follow[]>([]);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [askSwitch, setAskSwitch] = useState(false);
  const [modePref, setModeState] = useState<Mode>("freestyler");
  const [, setBeatsVer] = useState(0);
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [dbRatings, setDbRatings] = useState<Map<string, number[]>>(new Map());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const soloOwnsAudio = useRef(false);
  const [aTime, setATime] = useState(0);
  const [aDur, setADur] = useState(0);
  const [aErr, setAErr] = useState(false);
  const [aLoading, setALoading] = useState(false);
  const [aVol, setAVol] = useState(1);
  const real = !!current && isDbBeat(current);

  // One shared <audio> element: real uploaded beats play actual audio, never demo sound
  useEffect(() => {
    const a = audioRef.current; if (!a) return;
    setATime(0); setADur(0); setAErr(false);
    if (!current || !isDbBeat(current)) { a.pause(); a.removeAttribute("src"); a.load(); return; }
    if (!current.audioPath) { setAErr(true); console.warn("[audio] beat has no uploaded file", current.id); return; }
    let off = false; setALoading(true);
    audioUrl(current.audioPath).then((u) => {
      if (off) return;
      if (!u) { setAErr(true); setALoading(false); setPlaying(false); return; }
      a.src = u; a.load();
      if (playing) enhanceBeat(a);
    if (playing) a.play().catch((e) => console.error("[audio] play failed", e));
    });
    return () => { off = true; };
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const a = audioRef.current; if (!a || !real || aErr || !a.src) return;
    if (soloOwnsAudio.current) { a.pause(); return; }
    if (playing) enhanceBeat(a);
    // Only act when the element disagrees, so lock-screen handlers never trigger a second play()
    if (playing) { if (a.paused) a.play().catch((e) => console.error("[audio] play failed", e)); } else if (!a.paused) a.pause();
  }, [playing, real, aErr]);
  // Lock screen: real cover, title and producer of the beat that is actually loaded
  useEffect(() => {
    if (!current || !real) { void setNowPlaying(null); return; }
    const u = current.producer.replace(/^@/, "");
    const artist = profiles.find((p) => p.username === u)?.display_name || u;
    void setNowPlaying({ id: current.id, title: current.title, artist, cover: current.cover ?? null });
  }, [current?.id, current?.cover, current?.title, real, profiles]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (real) setPlaybackState(playing); }, [playing, real]);
  useEffect(() => { if (real) setPosition(aTime, aDur); }, [Math.floor(aTime / 5), aDur, real]); // eslint-disable-line react-hooks/exhaustive-deps
  // Playback queue: saved beats first (in order), then random catalog beats avoiding recent ones.
  // history = beats played before the current one, used by Previous.
  const hist = useRef<string[]>([]);
  const qRef = useRef({ current, saved, aTime: 0 });
  qRef.current = { current, saved, aTime };
  // Genre shuffle: while set, Next (button, swipe, lock screen, end of beat) stays inside that genre.
  const genreScope = useRef<{ g: string; heard: Set<string> } | null>(null);
  const nextInGenre = useCallback((cur: Beat | null) => {
    const scope = genreScope.current; if (!scope) return undefined;
    const inGenre = BEATS.filter((b) => isDbBeat(b) && b.audioPath && genresOf(b.genre).includes(scope.g));
    const pick = nextShuffled(inGenre.map((b) => b.id), scope.heard, cur?.id ?? null);
    if (pick.restarted) scope.heard = new Set();
    const next = inGenre.find((b) => b.id === pick.id);
    if (next) scope.heard.add(next.id);
    return next;
  }, []);
  const skip = useCallback((d: 1 | -1) => {
    if (soloOwnsAudio.current) return;
    const { current: cur, saved: sv } = qRef.current;
    const pool = BEATS.filter((b) => isDbBeat(b) && b.audioPath);
    if (!pool.length) return;
    if (d === 1 && genreScope.current) {
      const next = nextInGenre(cur);
      if (next) { if (cur) hist.current = [...hist.current, cur.id].slice(-50); setCurrent(next); setPlaying(true); return; }
      genreScope.current = null;
    }
    if (d === -1) {
      const a = audioRef.current;
      if (a && a.currentTime > 3) { a.currentTime = 0; setATime(0); return; } // restart first, like music apps
      const prevId = hist.current.pop(); const pb = prevId ? pool.find((b) => b.id === prevId) : undefined;
      if (pb) { setCurrent(pb); setPlaying(true); } else if (a) { a.currentTime = 0; }
      return;
    }
    const savedList = pool.filter((b) => sv.has(b.id));
    const i = cur ? savedList.findIndex((b) => b.id === cur.id) : -1;
    let next = savedList[i + 1] ?? (i < 0 ? savedList.find((b) => b.id !== cur?.id && !hist.current.slice(-savedList.length).includes(b.id)) : undefined);
    if (!next) {
      const recent = new Set([cur?.id, ...hist.current.slice(-Math.min(10, pool.length - 1))]);
      const fresh = pool.filter((b) => !recent.has(b.id));
      const from = fresh.length ? fresh : pool.filter((b) => b.id !== cur?.id);
      next = from[Math.floor(Math.random() * from.length)] ?? pool[0];
    }
    if (!next) return;
    if (cur) hist.current = [...hist.current, cur.id].slice(-50);
    setCurrent(next); setPlaying(true);
  }, [nextInGenre]);
  const shuffleGenre = useCallback((g: string) => {
    if (soloOwnsAudio.current || stackRef.current.some((x) => x.k === "call")) return;
    genreScope.current = { g, heard: new Set() };
    const cur = qRef.current.current;
    const next = nextInGenre(cur);
    if (!next) { genreScope.current = null; return; }
    if (cur && cur.id !== next.id) hist.current = [...hist.current, cur.id].slice(-50);
    setCurrent(next); setPlaying(true);
  }, [nextInGenre]);
  useEffect(() => {
    const register = () => setHandlers({
      nexttrack: () => skip(1),
      previoustrack: () => skip(-1),
      // iOS lock screen: call play()/pause() directly inside the handler — waiting for a React
      // re-render loses the system's permission to start sound while the screen is locked.
      play: () => {
        if (soloOwnsAudio.current) return;
        const a = audioRef.current; setPlaying(true); setPlaybackState(true);
        if (!a || !a.src) return;
        a.play().catch(async (err) => {
          if (err?.name === "NotAllowedError") { setPlaying(false); setPlaybackState(false); return; }
          // Link may have expired while paused: refresh it at the same position and retry
          const cur = qRef.current.current; if (!cur?.audioPath) return;
          const t = a.currentTime; const u = await audioUrl(cur.audioPath); if (!u) return;
          a.src = u; a.currentTime = t; a.play().catch((e) => console.error("[audio] resume failed", e));
        });
      },
      pause: () => { audioRef.current?.pause(); setPlaying(false); setPlaybackState(false); },
      seekto: (d) => { const a = audioRef.current; if (a && d.seekTime != null) { a.currentTime = d.seekTime; setATime(d.seekTime); } },
      seekbackward: (d) => { const a = audioRef.current; if (a) a.currentTime = Math.max(0, a.currentTime - (d.seekOffset ?? 10)); },
      seekforward: (d) => { const a = audioRef.current; if (a) a.currentTime = Math.min(a.duration || 0, a.currentTime + (d.seekOffset ?? 10)); },
      stop: () => { audioRef.current?.pause(); setPlaying(false); setPlaybackState(false); },
    });
    register();
    // iOS can drop handlers / desync state across background, lock and PWA resume: re-register and resync
    const resync = () => {
      register();
      const a = audioRef.current; if (!a || !a.getAttribute("src")) return;
      setPlaying(!a.paused); setPlaybackState(!a.paused);
      if (Number.isFinite(a.duration)) setPosition(a.currentTime, a.duration);
    };
    document.addEventListener("visibilitychange", resync);
    window.addEventListener("pageshow", resync);
    window.addEventListener("focus", resync);
    return () => { document.removeEventListener("visibilitychange", resync); window.removeEventListener("pageshow", resync); window.removeEventListener("focus", resync); };
  }, []);

  // Account session
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((ev, session) => {
      if (ev === "TOKEN_REFRESHED") return;
      const next = session?.user.id ?? null;
      if (activeAccount.current !== next) accountReads.current.invalidate();
      activeAccount.current = next;
      setUid(next);
    });
    supabase.auth.getSession().then(({ data }) => setUid(data.session?.user.id ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Push: attach this device to the signed-in account; open deep links from notification taps
  useEffect(() => {
    if (!uid) return;
    void syncPush();
    const open = (href: string) => {
      const go = new URL(href, window.location.origin).searchParams.get("go");
      if (!go) return;
      setStack((x) => [...x, parseNotificationGo(go)]);
      window.history.replaceState(null, "", "/");
    };
    const t = setTimeout(() => open(window.location.href), 300);
    const onMsg = (e: MessageEvent) => { if (e.data?.type === "br-go") open(e.data.url); };
    navigator.serviceWorker?.addEventListener("message", onMsg);
    return () => { clearTimeout(t); navigator.serviceWorker?.removeEventListener("message", onMsg); };
  }, [uid]);

  // App icon badge = real unread count (installed app, where supported)
  const unreadCount = notifs.filter((n) => !n.read).length;
  useEffect(() => {
    const n = navigator as Navigator & { setAppBadge?: (c: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    try { if (unreadCount > 0) void n.setAppBadge?.(unreadCount).catch(() => {}); else void n.clearAppBadge?.().catch(() => {}); } catch { /* unsupported */ }
  }, [unreadCount]);

  const refreshSocial = useCallback(async (id: string) => {
    const canCommit = accountReads.current.begin(id, () => activeAccount.current);
    const r = await loadSocial();
    const [rt, sv, nt, fs] = await Promise.all([
      supabase.from("beat_ratings").select("beat_id,rating").limit(10000),
      supabase.from("saved_beats").select("beat_key").eq("user_id", id),
      loadNotifications(id),
      supabase.from("freestyles").select(FREESTYLE_COLUMNS).eq("user_id", id).order("created_at", { ascending: false }).limit(500),
    ]);
    if (!canCommit()) return;
    registerBeats(r.beats); setBeatsVer((v) => v + 1);
    if (fs.data) setMySessions((fs.data as FreestyleRecord[]).map(toSession));
    const m = new Map<string, number[]>();
    for (const x of rt.data ?? []) { const k = "db:" + x.beat_id; m.set(k, [...(m.get(k) ?? []), x.rating]); }
    setDbRatings(m); setNotifs(nt);
    if (sv.data) setSaved(new Set(sv.data.map((x) => x.beat_key)));
    setProfiles(r.profiles); setFollows(r.follows);
    const mine = r.profiles.find((p) => p.id === id);
    if (mine) {
      setMe({ id, name: mine.display_name, username: mine.username, bio: mine.bio, genres: mine.genres, instagram: mine.instagram, photo: mine.avatar_url, city: mine.city, role: mine.role });
      setNeedsProfile(false);
    } else { setMe(null); setNeedsProfile(true); }
  }, []);
  useEffect(() => {
    if (uid === undefined) return;
    tabTrail.current = [];
    if (uid === null) { setMe(null); setNeedsProfile(false); setProfiles([]); setFollows([]); setMySessions([]); setSaved(new Set()); setNotifs([]); return; }
    refreshSocial(uid);
    const unsub = subscribeNotifications(uid, (row) => {
      loadNotifications(uid).then((rows) => { if (activeAccount.current === uid) setNotifs(rows); });
      if (activeAccount.current !== uid) return;
      // In-app message alert: skip the chat already on screen; one alert per notification across tabs
      if (row?.type !== "direct_message" && row?.type !== "group_message") return;
      const top = stackRef.current[stackRef.current.length - 1];
      if (row.type === "direct_message" && top?.k === "chat" && top.userId === row.actor_id) return;
      if (row.type === "group_message" && top?.k === "group" && top.id === row.entity_id) return;
      if (claimAlert(row.id)) toastRef.current(row.body);
    });
    const onFocus = () => refreshSocial(uid);
    window.addEventListener("focus", onFocus);
    return () => { window.removeEventListener("focus", onFocus); unsub(); };
  }, [uid, refreshSocial]);

  // Device-only extras (downloads, demo follows/Buddies, local ratings) are stored per account
  const [localFor, setLocalFor] = useState<string | null>(null);
  useEffect(() => { setHydrated(true); const md = localStorage.getItem("br_mode"); if (md) try { setModeState(JSON.parse(md) as Mode); } catch { setModeState(md as Mode); } }, []);
  useEffect(() => {
    setLocalFor(null);
    setDownloads(new Set()); setSavedSessions(new Set()); setFollowing(new Set()); setBuddies([]); setBeatRatings([]); setUserRatings([]);
    if (!uid) return;
    const get = <T,>(k: string): T | null => { try { const v = localStorage.getItem(`${k}:${uid}`) ?? localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
    const dl = get<string[]>("br_downloads"); if (dl) setDownloads(new Set(dl));
    const ss = get<string[]>("br_saved_sessions"); if (ss) setSavedSessions(new Set(ss));
    const fo = get<string[]>("br_following"); if (fo) setFollowing(new Set(fo));
    const bu = get<Buddy[]>("br_buddies"); if (bu) setBuddies(bu);
    const r = get<{ beats: BeatRatingRec[]; users: UserRatingRec[] }>("br_ratings"); if (r) { setBeatRatings(r.beats); setUserRatings(r.users); }
    // One-time move of old device data (from before accounts) into the first account that signs in here
    const old = get<Session[]>("br_sessions");
    if (old?.length) void supabase.from("freestyles").upsert(old.map((x) => ({ id: x.id, user_id: uid, title: x.title, participants: x.participants, beat_key: x.beat, secs: x.secs, visibility: x.visibility ?? "public" }))).then(({ error }) => { if (!error) refreshSocial(uid); });
    for (const k of ["br_sessions", "br_saved_beats", "br_downloads", "br_saved_sessions", "br_following", "br_buddies", "br_ratings"]) localStorage.removeItem(k);
    setLocalFor(uid);
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!localFor || localFor !== uid) return;
    const put = (k: string, v: unknown) => { try { localStorage.setItem(`${k}:${localFor}`, JSON.stringify(v)); } catch { /* quota */ } };
    put("br_downloads", [...downloads]); put("br_saved_sessions", [...savedSessions]); put("br_following", [...following]); put("br_buddies", buddies);
    put("br_ratings", { beats: beatRatings, users: userRatings });
  }, [localFor, uid, downloads, savedSessions, following, buddies, beatRatings, userRatings]);

  const role = me?.role ?? "freestyler";
  const mode: Mode = role === "producer" ? "producer" : role === "both" ? modePref : "freestyler";
  const P = mode === "producer";

  // Real social graph, derived
  const others = useMemo(() => profiles.filter((p) => p.id !== uid), [profiles, uid]);
  const byUser = useMemo(() => new Map(others.map((p) => [p.username, p])), [others]);
  const byId = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  // Shared profile link (/u/name): open that profile once the signed-in account and the accounts list are loaded
  const sharedProfile = useRef<string | null>(null);
  useEffect(() => { sharedProfile.current = profileFromPath(window.location.pathname); }, []);
  useEffect(() => {
    const wanted = sharedProfile.current?.toLowerCase();
    if (!wanted || !me) return;
    if (me.username.toLowerCase() === wanted) { setStack([]); setTab("profile"); }
    else {
      const hit = others.find((p) => p.username.toLowerCase() === wanted);
      if (!hit) return;
      setStack((x) => [...x, { k: "user", name: hit.username }]);
    }
    sharedProfile.current = null;
    window.history.replaceState(null, "", "/");
  }, [me, others]);
  const myCounts = useMemo(() => countsFor(uid ?? "", follows), [uid, follows]);
  const names = (ids: string[]) => ids.map((i) => byId.get(i)?.username).filter((x): x is string => !!x);
  const mergedFollowing = useMemo(() => new Set([...following, ...names(myCounts.following)]), [following, myCounts, byId]); // eslint-disable-line react-hooks/exhaustive-deps
  const lobby = useLobby(me?.username);
  const mergedBuddies = useMemo(() => [...names(myCounts.buddies).map((n) => ({ name: n, online: lobby.online.has(n) })), ...buddies], [buddies, myCounts, byId, lobby.online]); // eslint-disable-line react-hooks/exhaustive-deps

  // Splash: logo rotates, then flies into the header logo position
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
  toastRef.current = toast;
  useEffect(() => lobby.onLive((l) => toast(`@${l.from} wants to do some freestyle!`)), [lobby.onLive, toast]);

  const store: Store = useMemo(() => ({
    tab, profileTab, setProfileTab,
    goTab: (t, pt) => { if (t !== tabRef.current) tabTrail.current = [...tabTrail.current, tabRef.current].slice(-30); setStack([]); setTab(t); if (pt !== undefined) setProfileTab(pt); },
    push: (s) => setStack((x) => [...x, s]),
    pop: () => setStack((x) => x.slice(0, -1)),
    replace: (s) => setStack((x) => [...x.slice(0, -1), s]),
    reset: () => setStack([]),
    current, playing,
    play: (b) => { if (current?.id === b.id && aErr) { toast("Audio unavailable"); return; } if (current?.id === b.id) setPlaying((p) => !p); else {
      // Choosing a beat of another genre ends the genre shuffle; one of the same genre keeps it going.
      const scope = genreScope.current;
      if (scope) { if (genresOf(b.genre).includes(scope.g)) scope.heard.add(b.id); else genreScope.current = null; }
      setCurrent(b); setPlaying(true);
    } },
    setPlaying, stop: () => { genreScope.current = null; setCurrent(null); setPlaying(false); },
    saved,
    toggleSave: (b) => {
      const was = saved.has(b.id);
      setSaved((s) => { const n = new Set(s); if (was) n.delete(b.id); else n.add(b.id); return n; });
      toast(was ? "Removed from library" : "Beat saved");
      if (uid) void (was ? supabase.from("saved_beats").delete().eq("user_id", uid).eq("beat_key", b.id) : supabase.from("saved_beats").insert({ user_id: uid, beat_key: b.id })).then(({ error }) => {
        if (error) { toast("Couldn't sync your library"); setSaved((s) => { const n = new Set(s); if (was) n.add(b.id); else n.delete(b.id); return n; }); }
      });
    },
    downloads, downloading,
    download: (b) => {
      if (downloads.has(b.id)) { setDownloads((d) => { const n = new Set(d); n.delete(b.id); return n; }); toast("Download removed"); return; }
      setDownloading(b.id);
      window.setTimeout(() => { setDownloads((d) => new Set(d).add(b.id)); setDownloading(null); toast("Download complete"); }, 1100);
    },
    savedSessions,
    toggleSaveSession: (id) => setSavedSessions((s) => { const n = new Set(s); if (n.has(id)) { n.delete(id); toast("Removed from saved"); } else { n.add(id); toast("Session saved"); } return n; }),
    following: mergedFollowing,
    toggleFollow: (n) => {
      const p = byUser.get(n);
      if (p && uid) {
        if (p.id === uid) return; // never follow yourself
        if (followLock.has(p.id)) return; // ignore double taps / concurrent requests
        followLock.add(p.id);
        const done = () => followLock.delete(p.id);
        const on = follows.some((f) => f.follower_id === uid && f.following_id === p.id);
        if (on) {
          setFollows((f) => f.filter((x) => !(x.follower_id === uid && x.following_id === p.id)));
          supabase.from("follows").delete().eq("follower_id", uid).eq("following_id", p.id).then(({ error }) => { done(); if (error) { toast("Couldn't unfollow. Try again."); refreshSocial(uid); } });
        } else {
          setFollows((f) => [...f, { follower_id: uid, following_id: p.id }]);
          const mutual = follows.some((f) => f.follower_id === p.id && f.following_id === uid);
          toast(mutual ? `You and ${n} are now Buddies` : `Now following ${n}`);
          supabase.from("follows").insert({ follower_id: uid, following_id: p.id }).then(({ error }) => { done(); if (error) { toast("Couldn't follow. Try again."); refreshSocial(uid); } });
        }
        return;
      }
      setFollowing((s) => { const x = new Set(s); if (x.has(n)) x.delete(n); else { x.add(n); toast(`Now following ${n}`); } return x; });
    },
    buddies: mergedBuddies,
    lobby,
    addBuddy: (n) => {
      if (byUser.has(n)) { if (!mergedFollowing.has(n)) store.toggleFollow(n); toast("Following — you'll be Buddies when they follow back"); return; }
      setBuddies((b) => (b.some((x) => x.name === n) ? b : [{ name: n, online: true }, ...b])); setFollowing((s) => new Set(s).add(n)); toast("Buddy added: you follow each other");
    },
    me: me ?? { name: "", username: "", bio: "", genres: [], instagram: "", photo: null },
    setMe: async (m) => {
      if (!uid) return false;
      const { error } = await supabase.from("profiles").update({ display_name: m.name, username: m.username, bio: m.bio, genres: m.genres, instagram: m.instagram, avatar_url: m.photo, city: m.city ?? "" }).eq("id", uid);
      if (!error && (m.role ?? "freestyler") !== me?.role) { const r = await supabase.rpc("set_my_role", { _role: m.role ?? "freestyler" }); if (r.error) { toast("Couldn't save profile"); return false; } }
      if (error) { toast(error.code === "23505" ? "That username is taken" : "Couldn't save profile"); return false; }
      setMe({ ...m, id: uid }); refreshSocial(uid); return true;
    },
    profiles: others,
    real: (n) => { const p = byUser.get(n); if (!p) return null; const c = countsFor(p.id, follows); return { profile: p, followers: names(c.followers), following: names(c.following), buddies: names(c.buddies) }; },
    myFollowers: names(myCounts.followers),
    mySessions,
    recordRatings: ({ sessionId, beat, beatValue, user, userValue }) => {
      const date = new Date().toISOString();
      if (beatValue) setBeatRatings((r) => replaceSessionRating(r, { beatId: beat.id, title: beat.title, producer: beat.producer, value: beatValue, sessionId, date }, (a, b) => a.beatId === b.beatId));
      if (isDbBeat(beat) && uid) void (async () => {
        if (beatValue) await supabase.from("beat_ratings").insert({ beat_id: beat.id.slice(3), reviewer_id: uid, rating: beatValue, session_id: sessionId });
        await refreshSocial(uid);
      })();
      if (user && userValue) setUserRatings((r) => replaceSessionRating(r, { username: user, value: userValue, sessionId, date }, (a, b) => a.username === b.username));
    },
    notifs, unread: notifs.filter((n) => !n.read).length,
    markNotifsRead: (id) => { if (!uid) return; setNotifs((l) => l.map((n) => (!id || n.id === id ? { ...n, read: true } : n))); void markRead(uid, id); },
    beatDist: (b) => { const l = isDbBeat(b) ? dbRatings.get(b.id) ?? [] : []; return [5, 4, 3, 2, 1].map((v) => ({ v, n: l.filter((x) => x === v).length, total: l.length })); },
    beatRating: (b) => { if (isDbBeat(b)) { const l = dbRatings.get(b.id) ?? []; return { avg: l.length ? l.reduce((a, x) => a + x, 0) / l.length : 0, count: l.length }; } const base = baseRating(b.id); const mine = beatRatings.filter((r) => r.beatId === b.id); const count = base.count + mine.length; return { avg: count ? (base.avg * base.count + mine.reduce((a, r) => a + r.value, 0)) / count : 0, count }; },
    mode, setMode: (m) => { setModeState(m); if (tab !== "profile") { setStack([]); setTab("home"); } try { localStorage.setItem("br_mode", m); } catch { /* */ } if (tab !== "profile") toast(m === "producer" ? "Producer mode" : "Freestyler mode"); },
    myBeats: BEATS.filter((b) => isDbBeat(b) && b.producerId === uid),
    publishBeat: async (d, onStage) => {
      if (!uid) return null;
      onStage("preparing");
      const receipt = beatUploadReceipt(uid, d.file, d.ext);
      const { id, path } = receipt;
      const uploadAt = performance.now();
      try {
        if (receipt.uploaded && !await verifyBeatUpload(path, d.file.size)) throw new Error("The uploaded beat has the wrong size.");
        if (!receipt.uploaded) {
          try { await uploadAudio(path, d.file, d.mime, (p) => onStage("uploading", p)); }
          catch (e) { if (!await verifyBeatUpload(path, d.file.size).catch(() => false)) throw e; }
          receipt.uploaded = true;
          if (!await verifyBeatUpload(path, d.file.size)) throw new Error("The uploaded beat has the wrong size.");
        }
      } catch (e) { console.error("[publish] upload", e); toast(String(e).includes("413") ? "This file is too large." : "Upload or verification failed. Your file is still here."); return null; }
      const uploadMs = performance.now() - uploadAt;
      onStage("processing");
      const recordAt = performance.now();
      const { data: existing, error: readError } = await supabase.from("beats").select("id").eq("id", id).eq("producer_id", uid).maybeSingle();
      if (readError) { toast("Couldn't verify publication. Retry — your upload is retained."); return null; }
      if (!existing) {
        const { error } = await supabase.from("beats").insert({ id, producer_id: uid, title: d.title, cover_url: d.cover, bpm: d.bpm, genre: d.genre, mood: d.mood, description: d.description, hashtags: d.hashtags, duration_secs: d.durationSecs, file_name: d.file.name, audio_path: path, audio_mime_type: d.mime, file_size: d.file.size, source_type: "uploaded" });
        if (error) {
          const { data: committed } = await supabase.from("beats").select("id").eq("id", id).eq("producer_id", uid).maybeSingle();
          if (!committed) { console.error("[publish] insert", error); toast("Couldn't publish the beat. Retry — your upload is retained."); return null; }
        }
      }
      console.debug("[publish] timings", { uploadAndVerifyMs: uploadMs, recordMs: performance.now() - recordAt, duration: d.durationSecs, bytes: d.file.size });
      if (!(await audioUrl(path))) toast("Published, but the audio can't be played yet.");
      await refreshSocial(uid); forgetBeatUpload(uid, d.file); return "db:" + id;
    },
    updateBeat: async (id, d) => {
      const { error } = await supabase.from("beats").update({ title: d.title, cover_url: d.cover, bpm: d.bpm, genre: d.genre, mood: d.mood, description: d.description, hashtags: d.hashtags }).eq("id", id.slice(3));
      if (error) { toast("Couldn't save changes."); return false; }
      if (uid) await refreshSocial(uid); toast("Beat updated"); return true;
    },
    deleteBeat: async (b) => {
      if (current?.id === b.id) { setCurrent(null); setPlaying(false); }
      const { error } = await supabase.from("beats").delete().eq("id", b.id.slice(3));
      if (error) { toast("Couldn't delete the beat."); return false; }
      if (b.audioPath) await supabase.storage.from(AUDIO_BUCKET).remove([b.audioPath]);
      setSaved((x) => { const n = new Set(x); n.delete(b.id); return n; });
      if (uid) await refreshSocial(uid); toast("Beat deleted"); return true;
    },
    audio: { time: aTime, dur: aDur, err: aErr, loading: aLoading, vol: aVol, seek: (t) => { const a = audioRef.current; if (a && Number.isFinite(t)) { a.currentTime = t; setATime(t); } }, setVol: (v) => { setAVol(v); if (audioRef.current) audioRef.current.volume = v; } },
    userRating: (n) => { const base = baseRating("u:" + n); const mine = userRatings.filter((r) => r.username === n); const count = base.count + mine.length; return { avg: (base.avg * base.count + mine.reduce((a, r) => a + r.value, 0)) / count, count }; },
    logout: async () => { setCurrent(null); setPlaying(false); setStack([]); await detachPush(); await supabase.auth.signOut(); localStorage.removeItem("br_profile"); localStorage.removeItem("br_mode"); window.location.reload(); },
    deleteSession: async (id) => {
      const x = mySessions.find((z) => z.id === id);
      if (!uid || !x) { toast("You can only delete your own freestyles."); return false; }
      // RLS: only the owner's row can be deleted; the recording lives under the owner's folder
      const { data, error } = await supabase.from("freestyles").delete().eq("id", id).eq("user_id", uid).select("audio_path");
      if (error || !data?.length) { console.error("[freestyles] delete", error); toast("Couldn't delete the freestyle. Try again."); return false; }
      const path = data[0]?.audio_path;
      if (path && path.startsWith(`${uid}/`)) { const { error: e2 } = await supabase.storage.from(REC_BUCKET).remove([path]); if (e2) console.warn("[freestyles] recording file not removed", e2); }
      setMySessions((l) => l.filter((z) => z.id !== id));
      void queryClient.invalidateQueries({ queryKey: POST_QUERY });
      setSavedSessions((ss) => { if (!ss.has(id)) return ss; const n = new Set(ss); n.delete(id); return n; });
      toast("Freestyle deleted"); return true;
    },
    setSessionVisibility: async (id, v) => {
      if (!uid || !mySessions.some((z) => z.id === id)) { toast("You can only edit your own freestyles."); return false; }
      const { data, error } = await supabase.from("freestyles").update({ visibility: v }).eq("id", id).eq("user_id", uid).select("id");
      if (error || !data?.length) { console.error("[freestyles] visibility", error); toast("Couldn't update the freestyle. Try again."); return false; }
      setMySessions((l) => l.map((z) => z.id === id ? { ...z, visibility: v } : z));
      void queryClient.invalidateQueries({ queryKey: POST_QUERY });
      toast(v === "public" ? "Posted publicly" : "Moved to Saved"); return true;
    },
    addSession: async (x, au) => {
      if (!uid) return false;
      try {
        const read = async () => {
          const { data, error } = await supabase.from("freestyles").select(FREESTYLE_COLUMNS).eq("id", x.id).eq("user_id", uid).maybeSingle();
          if (error) throw error;
          return data as FreestyleRecord | null;
        };
        const existing = await read();
        // An unspecified caption, thumbnail or word list keeps what is stored; an explicit one replaces it.
        const caption = x.caption === undefined ? existing?.caption ?? "" : cleanCaption(x.caption);
        const record: FreestyleRecord = { id: x.id, user_id: uid, title: x.title.trim(), participants: x.participants, beat_key: x.beat, secs: x.secs, visibility: x.visibility ?? "private", audio_path: au?.path ?? x.audioPath ?? existing?.audio_path ?? null, audio_mime: au?.mime ?? x.mime ?? existing?.audio_mime ?? null, participant_ids: au?.participantIds ?? x.participantIds ?? existing?.participant_ids ?? [uid], cover_url: resolveCover(x.cover, existing?.cover_url), preview_start: resolvePreviewStart(x.previewStart, existing?.preview_start), caption, hashtags: captionHashtags(caption), thumb_url: x.thumb === undefined ? existing?.thumb_url ?? null : validCover(x.thumb) ? x.thumb : null, word_cues: x.words === undefined ? parseWordCues(existing?.word_cues) : x.words?.length ? x.words : null };
        const persisted = await persistFreestyle(record, { read, write: async (r) => {
          const { data, error } = await supabase.from("freestyles").upsert(r).select(FREESTYLE_COLUMNS).single();
          if (error) throw error;
          return data as FreestyleRecord;
        } });
        setMySessions((l) => [toSession(persisted), ...l.filter((z) => z.id !== x.id)]);
        void queryClient.invalidateQueries({ queryKey: POST_QUERY });
      } catch (error) { console.error("[freestyles] persistence", error); return false; }
      return true;
    },
    toast,
    beatEl: () => audioRef.current,
    skip,
    shuffleGenre,
    uid: uid ?? null,
    openShare: async () => {
      const url = profileShareUrl(me?.username ?? "");
      if (typeof navigator !== "undefined" && navigator.share) {
        try { await navigator.share({ title: "Beat Room", text: `Freestyle with me on Beat Room: @${me?.username}`, url }); return; } catch { /* cancelled: fallback */ }
      }
      setShare(true);
    },
  }), [tab, profileTab, current, playing, saved, downloads, downloading, savedSessions, following, buddies, me, mySessions, beatRatings, userRatings, toast, uid, follows, aTime, aDur, aErr, aLoading, aVol, mode, notifs, dbRatings, refreshSocial, byUser, byId, others, mergedFollowing, mergedBuddies, lobby, myCounts, refreshSocial]); // eslint-disable-line react-hooks/exhaustive-deps

  const top = stack[stack.length - 1];
  const soloActive = !!me && !P && tab === "rec" && (!top || stack.some((x) => x.k === "solo-recording" || x.k === "solo-review" || x.k === "solo-session"));
  soloOwnsAudio.current = soloActive;
  useEffect(() => {
    if (!soloActive) return;
    audioRef.current?.pause(); setCurrent(null); setPlaying(false);
  }, [soloActive]);
  const showNav = !!me && (!top || !FULLSCREEN.includes(top.k));

  const renderScr = (s: Scr, active: boolean) => {
    switch (s.k) {
      case "genre": return <GenreScreen g={s.g} />;
      case "playlist": return <PlaylistScreen id={s.id} />;
      case "notifs": return <NotificationsScreen />;
      case "messages": return <MessagesScreen />;
      case "close-friends": return <CloseFriendsScreen key={uid} />;
      case "story-create": return <StoryCreateScreen key={uid} active={active} />;
      case "chat": return <ChatScreen key={s.userId} userId={s.userId} active={active} />;
      case "new-group": return <NewGroupScreen />;
      case "group": return <GroupChatScreen key={s.id} groupId={s.id} active={active} />;
      case "lives": return <LivesScreen />;
      case "live": return <LiveScreen id={s.id} />;
      case "watch": return <WatchScreen room={s.room} />;
      case "user": return <UserProfile name={s.name} />;
      case "producer": return <ProducerProfile name={s.name} />;
      case "edit": return <EditProfile />;
      case "follows": return <FollowsScreen mode={s.mode} name={s.name} />;
      case "session": return <SessionPlayer s={s.s} />;
      case "post-feed": return <PostFeedScreen authorId={s.author} postId={s.postId} />;
      case "freels": return <FreelsScreen startId={s.startId} active={active} />;
      case "solo-recording": return <SoloRecordingScreen />;
      case "solo-review": return <SoloReviewScreen />;
      case "solo-session": return <SoloSessionScreen active={active} />;
      case "room": return <RoomChooser />;
      case "buddies": return <BuddiesScreen />;
      case "preflight": return <Preflight cfg={s.cfg} />;
      case "random": return <RandomScreen cfg={s.cfg} />;
      case "waiting": return <WaitingScreen cfg={s.cfg} />;
      case "call": return <CallScreen cfg={s.cfg} />;
      case "end": return <EndScreen sum={s.sum} />;
      case "publish": return <PublishScreen />;
      case "beat": return <BeatDetail id={s.id} />;
      case "player": return <FullPlayer />;
      case "invite": return <InviteScreen id={s.id} />;
      case "beatlives": return <BeatLivesScreen />;
    }
  };
  const nav = (t: Tab) => store.goTab(t);
  const roomOn = top?.k === "room" || (!P && tab === "rec" && !top);
  useAppSwipes(() => {
    // The shared catalog player must never change the beat controlled by an active call.
    if (stackRef.current.some(screen => screen.k === "call") || soloOwnsAudio.current) return;
    skip(1);
  }, () => {
    const previous = tabTrail.current.pop();
    if (previous) { setStack([]); setTab(previous); }
  }, () => !stackRef.current.length && tabTrail.current.length > 0);
  const backSelectors: Partial<Record<Scr["k"], string>> = {
    room: 'button[aria-label="Close"]', preflight: 'button[aria-label="Close"]',
    random: 'button[aria-label="Cancel"]', waiting: 'button[aria-label="Cancel"]',
    call: 'button[aria-label="Leave Call"]', watch: 'button[aria-label="Back"]',
    "solo-recording": 'button[aria-label="Close take"]',
    "solo-review": 'button[aria-label="Back to session"]',
    player: 'button[aria-label="Close player"]',
  };

  return (
    <StoreCtx.Provider value={store}>
      <DmUnreadSync uid={uid} />
      <SoloRecordProvider uid={uid ?? null} active={soloActive}>
      <div className={`relative h-[100dvh] w-full max-w-full overflow-hidden bg-background text-foreground lg:flex ${splash !== "done" ? "splashing" : ""}`}>
        {showNav && (
          <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-surface/40 px-4 py-6 lg:flex xl:w-64">
            <div className="mb-8 flex items-center gap-2 px-2"><Logo splashTarget className="h-9 w-9" /><span className="font-display text-xl font-bold tracking-tight">Beat Room</span></div>
            <nav className="flex flex-col gap-1">
              <SideBtn icon={Home} label="Home" active={tab === "home" && !top} onClick={() => nav("home")} />
              <SideBtn icon={P ? BarChart3 : Library} label={P ? "Analytics" : "Beat Library"} active={tab === (P ? "rec" : "library") && !top} onClick={() => nav(P ? "rec" : "library")} />
              <button onClick={() => { if (P) { if (role === "both") setAskSwitch(true); else toast("Switch to Freestyler mode to start a session"); } else if (top?.k !== "room") store.push({ k: "room" }); }}
                className={`press my-2 flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-left font-display font-bold transition hover:bg-surface-2 ${roomOn ? "border-primary bg-primary/15" : "border-border bg-surface"}`}>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-foreground shadow-[0_6px_20px_-6px_var(--primary)]"><Logo className={`h-8 w-8 ${top?.k === "room" ? "animate-slow-spin" : ""}`} /></span>{P ? "Publish beat" : "Beat Room"}
              </button>
              <SideBtn icon={Search} label="Search" active={tab === "search" && !top} onClick={() => nav("search")} />
              <SideBtn icon={User} label="Profile" active={tab === "profile" && !top} onClick={() => nav("profile")} />
            </nav>
            <p className="mt-auto px-2 font-display text-[11px] font-semibold uppercase tracking-[0.3em] text-muted-foreground">Beat the <span className="text-primary">distance.</span></p>
          </aside>
        )}
        <div className={`relative h-full min-w-0 flex-1 transition-opacity duration-300 ${splash === "on" ? "opacity-0" : "opacity-100"}`}>
          {hydrated && uid === null && <AuthScreen />}
          {hydrated && uid && needsProfile && <Onboarding uid={uid} onDone={(m) => { setMe(m); setNeedsProfile(false); refreshSocial(uid); }} />}
          {me && <div data-swipe-back-scope data-swipe-tab-back={tab !== "rec" || P ? "" : undefined} data-swipe-back-selector={tab === "rec" && !P ? 'button[aria-label="Close recording flow"]' : undefined} data-tab-scroll className="no-scrollbar h-full overflow-y-auto overflow-x-hidden overscroll-contain pb-44 safe-top lg:pb-28">
            <div className="mx-auto w-full max-w-[1320px]">
              {tab === "home" && (P ? <ProducerHome /> : <HomeScreen active={!top} />)}
              {tab === "rec" && (P ? <AnalyticsScreen /> : <RecScreen active={soloActive && !top} />)}
              {tab === "library" && <BeatLibrary />}
              {tab === "search" && <SearchScreen />}
              {tab === "profile" && <ProfileScreen />}
            </div>
          </div>}

          {stack.map((s, i) => <div key={i} data-swipe-back-scope data-swipe-back-selector={backSelectors[s.k]} className={i === stack.length - 1 ? "" : "hidden"}>{renderScr(s, i === stack.length - 1)}</div>)}

          {showNav && current && !soloActive && (
            <div data-mini-player className="absolute inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+88px)] z-30 flex items-center gap-3 rounded-2xl border border-border bg-surface/95 p-2 pr-3 backdrop-blur animate-fade-up md:inset-x-auto md:right-6 md:w-[420px] lg:bottom-6">
              <button data-mini-beat-content onClick={() => store.push({ k: "player" })} aria-label="Open player" className="shrink-0"><Cover index={beatIdx(current)} title={current.title} size={42} rounded="rounded-lg" /></button>
              <button data-mini-beat-content onClick={() => store.push({ k: "player" })} aria-label="Open player" className="min-w-0 flex-1 text-left">
                <p className="truncate font-display text-sm font-bold">{current.title}</p>
                <p className="truncate text-xs text-muted-foreground">{current.producer}</p>
              </button>
              {real ? (aErr ? <span className="shrink-0 text-xs font-semibold text-primary">Audio unavailable</span> : <div className="hidden w-40 shrink-0 items-center gap-2 sm:flex">
                <span className="text-[10px] tabular-nums text-muted-foreground">{mmssT(aTime)}</span>
                <input type="range" aria-label="Seek" min={0} max={aDur || 0} step={0.1} value={aTime} onChange={(e) => store.audio.seek(Number(e.target.value))} className="h-1 min-w-0 flex-1 accent-primary" />
                <span className="text-[10px] tabular-nums text-muted-foreground">{aDur ? mmssT(aDur) : "--:--"}</span>
              </div>) : <Wave playing={playing} bars={10} />}
              <PlayBtn on={playing} onClick={() => setPlaying((p) => !p)} size={36} />
              <button aria-label="Close player" className="press text-muted-foreground" onClick={store.stop}><X className="h-4 w-4" /></button>
            </div>
          )}

          <audio ref={audioRef} preload="auto" crossOrigin="anonymous" className="hidden"
            onTimeUpdate={(e) => setATime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => { setADur(e.currentTarget.duration || 0); setALoading(false); }}
            onPlaying={() => { setALoading(false); }}
            onWaiting={() => setALoading(true)}
            onPlay={(e) => { if (soloOwnsAudio.current || document.querySelector("[data-story-viewer]")) { e.currentTarget.pause(); setPlaying(false); return; } setPlaying(true); setPlaybackState(true); }}
            onPause={(e) => { const a = e.currentTarget; if (a.ended || !a.getAttribute("src") || a.readyState < 1) return; setPlaying(false); setPlaybackState(false); setPosition(a.currentTime, a.duration); }}
            onEnded={() => { if (stack.some((x) => x.k === "call")) setPlaying(false); else skip(1); }}
            onError={(e) => { const err = e.currentTarget.error; if (!e.currentTarget.getAttribute("src")) return; console.error("[audio] load error", current?.id, err?.code, err?.message); setAErr(true); setALoading(false); setPlaying(false); toast("Audio unavailable"); }} />

          {showNav && (
            <nav className="absolute inset-x-0 bottom-0 z-30 border-t border-border bg-background/90 pt-2 backdrop-blur lg:hidden" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}>
              <div className="mx-auto grid max-w-xl grid-cols-5 items-end">
                <NavBtn icon={Home} label="Home" active={tab === "home" && !top} onClick={() => nav("home")} />
                <NavBtn icon={P ? BarChart3 : Library} label={P ? "Analytics" : "Beat Library"} active={tab === (P ? "rec" : "library") && !top} onClick={() => nav(P ? "rec" : "library")} />
                <div className="flex justify-center">
                  <button aria-label="Beat Room" onClick={() => { if (P) { if (role === "both") setAskSwitch(true); else toast("Switch to Freestyler mode to start a session"); } else if (top?.k !== "room") store.push({ k: "room" }); }}
                    className={`press -mt-8 grid h-[68px] w-[68px] place-items-center rounded-full bg-foreground shadow-[0_8px_30px_-6px_var(--primary)] ${roomOn ? "ring-2 ring-primary ring-offset-4 ring-offset-background" : ""}`}>
                    <Logo className={`h-[62px] w-[62px] ${top?.k === "room" ? "animate-slow-spin" : ""}`} />
                  </button>
                </div>
                <NavBtn icon={Search} label="Search" active={tab === "search" && !top} onClick={() => nav("search")} />
                <NavBtn icon={User} label="Profile" active={tab === "profile" && !top} onClick={() => nav("profile")} />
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

        {me && lobby.incoming && (() => { const iv = lobby.incoming; const b = beatById(iv.beat); const who = byUser.get(iv.from); return (
          <div className="absolute inset-0 z-[60] flex items-center justify-center bg-background/80 p-6 backdrop-blur-sm animate-fade-up">
            <div className="w-full max-w-sm rounded-3xl border border-purple/50 bg-surface p-6 text-center">
              <div className="flex justify-center"><Avatar name={iv.from} photo={who?.avatar_url ?? null} size={72} active /></div>
              <p className="mt-3 font-display text-xl font-bold">@{iv.from} invited you to a Beat Room</p>
              <p className="mt-1 text-sm text-muted-foreground">{b.title} · {b.bpm} BPM · {iv.bars} bars</p>
              <div className="mt-5 flex gap-2">
                <button onClick={() => { lobby.reply({ to: iv.from, from: me.username, room: iv.room, ok: false }); lobby.clearIncoming(); if (uid) void respondInvite(iv, uid, "declined"); }} className="press flex-1 rounded-full bg-surface-2 py-3.5 font-semibold">Decline</button>
                <button onClick={async () => { lobby.clearIncoming(); const r = uid ? await respondInvite(iv, uid, "accepted") : "accepted"; if (r !== "accepted") { toast("Invite expired · This Beat Room invitation is no longer active."); return; } lobby.reply({ to: iv.from, from: me.username, room: iv.room, ok: true }); setStack([{ k: "preflight", cfg: { mode: "buddy", beat: b, bars: iv.bars, turnOn: iv.turnOn, invited: [], participants: [me.name, iv.from], room: iv.room, host: false } }]); }} className="press glow-red flex-1 rounded-full bg-primary py-3.5 font-semibold">Join</button>
              </div>
            </div>
          </div>); })()}
        {toastMsg && (
          <div className="absolute inset-x-0 z-[70] flex justify-center" style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }}>
            <div className="animate-toast-in flex items-center gap-2 rounded-full border border-border bg-surface-2 px-4 py-2 text-sm font-medium shadow-xl"><span className="h-2 w-2 rounded-full bg-primary" />{toastMsg}</div>
          </div>
        )}

        {share && (
          <Sheet onClose={() => setShare(false)} title="Invite to Beat Room">
            <div className="flex items-center gap-2 rounded-2xl bg-surface-2 px-4 py-3 text-sm"><Link2 className="h-4 w-4 text-purple-light" /><span className="truncate">beatroom.app/u/{me?.username}</span></div>
            <div className="mt-4 grid grid-cols-3 gap-3">
              {[{ l: "WhatsApp", I: MessageCircle }, { l: "Messages", I: Smartphone }, { l: "Instagram", I: Instagram }, { l: "Telegram", I: Send }, { l: "Mail", I: Mail }, { l: "Copy link", I: Copy }].map(({ l, I }) => (
                <button key={l} onClick={() => { if (l === "Copy link") navigator.clipboard?.writeText(`https://beatroom.app/u/${me?.username}`).catch(() => {}); setShare(false); toast(l === "Copy link" ? "Link copied" : `Shared to ${l}`); }}
                  className="press flex flex-col items-center gap-2 rounded-2xl bg-surface-2 py-4 text-xs font-semibold"><I className="h-6 w-6" />{l}</button>
              ))}
            </div>
          </Sheet>
        )}
        {askSwitch && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center bg-background/80 p-6 backdrop-blur-sm" onClick={() => setAskSwitch(false)}>
            <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-3xl border border-border bg-surface p-6 text-center">
              <p className="font-display text-xl font-bold">Do you want to switch to Freestyler mode?</p>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <button onClick={() => setAskSwitch(false)} className="press rounded-full bg-surface-2 py-3 font-semibold">Cancel</button>
                <button onClick={() => { setAskSwitch(false); store.setMode("freestyler"); setTimeout(() => store.push({ k: "room" }), 0); }} className="press rounded-full bg-primary py-3 font-semibold text-primary-foreground">Switch &amp; Continue</button>
              </div>
            </div>
          </div>
        )}
      </div>
      </SoloRecordProvider>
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
