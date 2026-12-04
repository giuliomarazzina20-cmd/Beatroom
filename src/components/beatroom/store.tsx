import type { Notif } from "./notifications";
import { createContext, useContext } from "react";
import type { Beat, Session } from "./data";
import type { Profile, Role } from "./social";
import type { Lobby } from "./realtime";
import type { SessionRecordings } from "./session-recordings";

export type SessionCfg = {
  mode: "buddy" | "random";
  beat: Beat;
  bars: 4 | 8 | 16;
  turnOn: boolean;
  invited: string[];
  participants: string[];
  /** Real room id (real Buddies). host = the one who invited. */
  room?: string;
  /** Public = listed in Watch Lives while active. */
  vis?: "public" | "private";
  host?: boolean;
  /** Local auto-answering test participant; never a real account or room. */
  bot?: "simon";
};
export type Summary = { cfg: SessionCfg; secs: number; recordings: SessionRecordings; played: Record<string, number> };

export type Scr =
  | { k: "genre"; g: string }
  | { k: "playlist"; id: string }
  | { k: "notifs" }
  | { k: "messages" }
  | { k: "close-friends" }
  | { k: "story-create" }
  | { k: "chat"; userId: string }
  | { k: "new-group" }
  | { k: "group"; id: string }
  | { k: "lives" }
  | { k: "live"; id: string }
  | { k: "user"; name: string }
  | { k: "producer"; name: string }
  | { k: "edit" }
  | { k: "follows"; mode: "followers" | "following" | "buddies" | "mutual"; name?: string }
  | { k: "session"; s: Session }
  | { k: "post-feed"; author: string; postId: string }
  | { k: "freels"; startId: string }
  | { k: "solo-recording" }
  | { k: "solo-review" }
  | { k: "solo-session" }
  | { k: "room" }
  | { k: "buddies" }
  | { k: "preflight"; cfg: SessionCfg }
  | { k: "random"; cfg: SessionCfg }
  | { k: "waiting"; cfg: SessionCfg }
  | { k: "call"; cfg: SessionCfg }
  | { k: "end"; sum: Summary }
  | { k: "publish" }
  | { k: "beat"; id: string }
  | { k: "beatlives" }
  | { k: "player" }
  | { k: "invite"; id: string }
  | { k: "watch"; room: string };

export type Mode = "freestyler" | "producer";
/** Promotion is for accounts with a producer role; the Beat Library tab only exists outside Producer mode, so the mode switch cannot gate it. */
export const canPromoteBeat = (role: Role | undefined): boolean => role === "producer" || role === "both";
/** "rec" = solo Record (freestyler, opened from the Beat Room chooser) or Analytics (producer); "library" = Beat Library. */
export type Tab = "home" | "rec" | "library" | "search" | "profile";
export type Me = { name: string; username: string; bio: string; genres: string[]; instagram: string; photo: string | null; city?: string; role?: Role; id?: string };
export type Buddy = { name: string; online: boolean };
export type RealInfo = { profile: Profile; followers: string[]; following: string[]; buddies: string[] };

export type Store = {
  tab: Tab; goTab: (t: Tab, profileTab?: number) => void; profileTab: number; setProfileTab: (n: number) => void;
  push: (s: Scr) => void; pop: () => void; replace: (s: Scr) => void; reset: () => void;
  current: Beat | null; playing: boolean; play: (b: Beat) => void; setPlaying: (p: boolean) => void; stop: () => void;
  saved: Set<string>; toggleSave: (b: Beat) => void;
  downloads: Set<string>; downloading: string | null; download: (b: Beat) => void;
  savedSessions: Set<string>; toggleSaveSession: (id: string) => void;
  following: Set<string>; toggleFollow: (n: string) => void;
  buddies: Buddy[]; addBuddy: (n: string) => void;
  me: Me; setMe: (m: Me) => Promise<boolean>;
  /** Real accounts (excluding me) */
  profiles: Profile[];
  real: (username: string) => RealInfo | null;
  myFollowers: string[];
  notifs: Notif[]; unread: number; markNotifsRead: (id?: string) => void;
  beatDist: (b: Beat) => { v: number; n: number; total: number }[];
  mode: Mode; setMode: (m: Mode) => void;
  myBeats: Beat[];
  publishBeat: (d: { title: string; cover: string | null; bpm: number; genre: string; mood: string; description: string; hashtags: string[]; durationSecs: number; file: File; mime: string; ext: string }, onStage: (stage: "preparing" | "uploading" | "processing", pct?: number) => void) => Promise<string | null>;
  updateBeat: (id: string, d: { title: string; cover: string | null; bpm: number; genre: string; mood: string; description: string; hashtags: string[] }) => Promise<boolean>;
  deleteBeat: (b: Beat) => Promise<boolean>;
  /** Real audio player state */
  audio: { time: number; dur: number; err: boolean; loading: boolean; vol: number; seek: (t: number) => void; setVol: (v: number) => void };
  mySessions: Session[]; deleteSession: (id: string) => Promise<boolean>; setSessionVisibility: (id: string, v: "public" | "private") => Promise<boolean>; addSession: (s: Session, audio?: { path: string; mime: string; participantIds: string[] }) => Promise<boolean>;
  recordRatings: (r: { sessionId: string; beat: Beat; beatValue: number; user?: string | undefined; userValue: number; countUse?: boolean }) => void;
  beatRating: (b: Beat) => { avg: number; count: number };
  userRating: (name: string) => { avg: number; count: number };
  logout: () => void;
  lobby: Lobby;
  toast: (m: string) => void;
  /** Shared beat <audio> element (for mixing into recordings). */
  beatEl: () => HTMLAudioElement | null;
  /** Next/previous in the playback queue (saved first, then random). */
  skip: (d: 1 | -1) => void;
  /** Starts a random beat of the genre; Next stays inside that genre until a beat of another genre is chosen. */
  shuffleGenre: (g: string) => void;
  uid: string | null;
  openShare: () => void;
};

export const StoreCtx = createContext<Store | null>(null);
export const useStore = () => useContext(StoreCtx)!;
