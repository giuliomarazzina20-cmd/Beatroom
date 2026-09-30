export type Beat = {
  id: string; title: string; producer: string; bpm: number; genre: string; mood: string; duration: string;
  /** Only for beats published by real accounts (id starts with "db:") */
  cover?: string | null; producerId?: string; description?: string; created?: string; plays?: number; uses?: number; saves?: number;
  /** Storage path of the real uploaded audio (real beats only) */
  audioPath?: string | null; mime?: string | null;
};

export const isDbBeat = (b: Beat) => b.id.startsWith("db:");
/** Replace the published (database) beats inside BEATS, newest first */
export function registerBeats(list: Beat[]) {
  for (let i = BEATS.length - 1; i >= 0; i--) if (isDbBeat(BEATS[i]!)) BEATS.splice(i, 1);
  BEATS.unshift(...list);
}
const hashId = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
/** Plays / Beat Room uses / saves: real counters for published beats, stable mock numbers otherwise */
export function beatStats(b: Beat) {
  if (isDbBeat(b)) return { plays: b.plays ?? 0, uses: b.uses ?? 0, saves: b.saves ?? 0 };
  const h = hashId(b.id);
  return { plays: 400 + (h % 3200), uses: 40 + (h % 260), saves: 20 + ((h >> 3) % 180) };
}
/** Last 7 days uses, mock trend */
export function weekTrend(seed: string, total: number) {
  const h = hashId(seed);
  return Array.from({ length: 7 }, (_, i) => Math.max(0, Math.round((total / 7) * (0.55 + (((h >> i) & 7) / 7) * 0.9))));
}

const B = (title: string, producer: string, bpm: number, genre: string, mood: string, duration: string): Beat => ({
  id: title.toLowerCase().replace(/[^a-z0-9]/g, ""), title: title.toUpperCase(), producer, bpm, genre, mood, duration,
});

export const BEATS: Beat[] = [
  B("Midnight Run", "@nox", 92, "Boom Bap", "Nighttime", "3:12"),
  B("No Signal", "@prodleo", 92, "Boom Bap", "Dark", "2:58"),
  B("Nightline", "@kairo.wav", 88, "Lo-Fi", "Chill", "3:24"),
  B("Rosso", "@mattybeats", 98, "Trap", "Aggressive", "2:46"),
  B("Underground", "@fra808", 86, "Boom Bap", "Raw", "3:05"),
  B("Concrete Dreams", "@nox", 90, "Old School", "Nostalgic", "3:30"),
  B("Purple Smoke", "@junobeats", 84, "Jazz Rap", "Smooth", "3:18"),
  B("After Hours", "@rvn", 82, "Lo-Fi", "Nighttime", "2:52"),
  B("Red Lights", "@mattybeats", 140, "Drill", "Tense", "2:40"),
  B("Last Train", "@kairo.wav", 94, "Boom Bap", "Melancholic", "3:08"),
  B("Cold Streets", "@niko.prod", 142, "Drill", "Cold", "2:36"),
  B("No Mercy", "@fra808", 96, "Trap", "Aggressive", "2:44"),
  B("City Echo", "@prodleo", 90, "Jazz Rap", "Urban", "3:14"),
  B("Broken Speakers", "@ale.wav", 100, "Old School", "Gritty", "3:02"),
  B("Neon Alley", "@junobeats", 88, "Lo-Fi", "Dreamy", "3:20"),
  B("Backseat Flow", "@ale.wav", 104, "Old School", "Groove", "2:55"),
  B("Late Checkout", "@rvn", 86, "Jazz Rap", "Relaxed", "3:26"),
  B("Zero Gravity", "@niko.prod", 144, "Trap", "Spacey", "2:48"),
  B("Sidewalk", "@junobeats", 90, "Jazz Rap", "Sunny", "3:00"),
  B("Northside", "@niko.prod", 94, "Drill", "Dark", "2:50"),
];

export const beatById = (id: string) => BEATS.find((b) => b.id === id) ?? BEATS[0]!;
export const ROOM_BEATS = BEATS.slice(0, 8);

export const PLAYLISTS = [
  { id: "p1", title: "Night Sessions", beats: ["midnightrun", "nightline", "afterhours", "neonalley"] },
  { id: "p2", title: "Old School Pack", beats: ["concretedreams", "brokenspeakers", "backseatflow"] },
  { id: "p3", title: "Chill Freestyle", beats: ["purplesmoke", "latecheckout", "sidewalk"] },
  { id: "p4", title: "Milano Nights", beats: ["nosignal", "cityecho", "lasttrain", "rosso"] },
  { id: "p5", title: "Red Room", beats: ["rosso", "redlights", "nomercy"] },
  { id: "p6", title: "Underground", beats: ["underground", "coldstreets", "northside"] },
];

export const GENRES = ["Boom Bap", "Trap", "Drill", "Jazz Rap", "Lo-Fi", "Old School"];

export type Producer = { name: string; bio: string; followers: number; following: number; plays: number; uses: number };
export const PRODUCERS: Producer[] = [
  { name: "nox", bio: "Late-night Boom Bap from Milan. Dusty samples, heavy drums.", followers: 18400, following: 212, plays: 1_240_000, uses: 8920 },
  { name: "prodleo", bio: "Beats for those who close their eyes and zone out. Turin.", followers: 12900, following: 180, plays: 910_000, uses: 6410 },
  { name: "kairo.wav", bio: "Lo-Fi and Boom Bap. Vinyl, rain, 88 BPM.", followers: 9800, following: 305, plays: 640_000, uses: 4120 },
  { name: "mattybeats", bio: "Trap and Drill. Red is my color.", followers: 15200, following: 98, plays: 1_080_000, uses: 7300 },
  { name: "fra808", bio: "808s and concrete. Underground Naples.", followers: 7600, following: 144, plays: 480_000, uses: 3380 },
  { name: "junobeats", bio: "Jazz Rap, warm guitars, smooth grooves.", followers: 6900, following: 260, plays: 420_000, uses: 2950 },
  { name: "niko.prod", bio: "Drill and spacey Trap. Bologna.", followers: 8800, following: 121, plays: 560_000, uses: 3710 },
  { name: "rvn", bio: "After hours only. Sounds for 3 AM.", followers: 5400, following: 77, plays: 330_000, uses: 2210 },
  { name: "ale.wav", bio: "Old school vibes, soul samples.", followers: 6100, following: 190, plays: 390_000, uses: 2600 },
];
export const producerByName = (n: string) => PRODUCERS.find((p) => p.name === n.replace("@", ""))!;

export type UserP = { name: string; city: string; bio: string; followers: number; following: number; buddies: number; hours: number; sessions: number; genres: string[] };
const U = (name: string, city: string, genres: string[], i: number): UserP => ({
  name, city, genres,
  bio: `Freestyler from ${city}. ${genres[0]} in my blood, always ready for a Beat Room.`,
  followers: 3200 - i * 211, following: 140 + i * 13, buddies: 12 + (i % 9), hours: 96 - i * 6, sessions: 410 - i * 27,
});
export const USERS: UserP[] = [
  U("Riko17", "Rome", ["Boom Bap", "Old School"], 0),
  U("Anto.wav", "Naples", ["Trap", "Drill"], 1),
  U("KappaMI", "Milan", ["Drill"], 2),
  U("LeoBars", "Turin", ["Boom Bap"], 3),
  U("GVN", "Genoa", ["Jazz Rap"], 4),
  U("FraFlow", "Bologna", ["Jazz Rap", "Lo-Fi"], 5),
  U("Tommy94", "Verona", ["Trap"], 6),
  U("RhymeKid", "Florence", ["Lo-Fi"], 7),
  U("Zeno", "Bari", ["Old School"], 8),
  U("Ciro.wav", "Naples", ["Boom Bap"], 9),
  U("Simon17", "Milan", ["Old School", "Boom Bap"], 5),
  U("LucaRhyme", "Rome", ["Boom Bap"], 3),
  U("MarcoFlow", "Milan", ["Trap"], 6),
  U("FlowMike", "Padua", ["Jazz Rap"], 7),
  U("GiulioBars", "Parma", ["Drill"], 8),
  U("Andrea.wav", "Pisa", ["Lo-Fi"], 9),
  U("Matteo17", "Bergamo", ["Boom Bap"], 4),
  U("Nico99", "Cagliari", ["Old School"], 6),
  U("AleMI", "Milan", ["Trap"], 7),
  U("EdoBeat", "Trento", ["Jazz Rap"], 8),
  U("Tommy.wav", "Lecce", ["Drill"], 9),
];
export const userByName = (n: string) => USERS.find((u) => u.name === n) ?? U(n, "Italy", ["Boom Bap"], 5);

export const FREESTYLER_RANKING = USERS.slice(0, 10).map((u, i) => ({ ...u, delta: [0, 2, -1, 1, 0, -2, 3, 0, -1, 1][i]! }));
export const PRODUCER_RANKING = [...PRODUCERS].sort((a, b) => b.uses - a.uses);

export const INITIAL_BUDDIES = [
  { name: "LucaRhyme", online: true },
  { name: "MarcoFlow", online: true },
  { name: "FlowMike", online: true },
  { name: "GiulioBars", online: true },
  { name: "Andrea.wav", online: true },
  { name: "Matteo17", online: true },
  { name: "Nico99", online: true },
  { name: "LeoBars", online: false },
  { name: "AleMI", online: false },
  { name: "EdoBeat", online: false },
  { name: "Tommy.wav", online: false },
];

export const FOLLOWERS = ["LucaRhyme", "MarcoFlow", "Riko17", "FraFlow", "GiulioBars", "Zeno", "Andrea.wav", "Anto.wav", "RhymeKid", "Nico99"];
export const FOLLOWING = ["LucaRhyme", "Riko17", "KappaMI", "LeoBars", "GVN", "Simon17", "FlowMike", "Ciro.wav"];

export type Session = { id: string; title: string; participants: string[]; beat: string; secs: number; date: string; visibility?: "public" | "private" };
export type BeatRatingRec = { beatId: string; title: string; producer: string; value: number; sessionId: string; date: string };
export type UserRatingRec = { username: string; value: number; sessionId: string; date: string };
const hash = (str: string) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
/** Valutazione mock di base, deterministica per id */
export const baseRating = (id: string) => { const h = hash(id); return { avg: 3.9 + (h % 10) / 10, count: 24 + (h % 220) }; };
export const MY_SESSIONS: Session[] = [
  { id: "s1", title: "Session with LucaRhyme and MarcoFlow", participants: ["Stefano", "LucaRhyme", "MarcoFlow"], beat: "midnightrun", secs: 381, date: "Yesterday" },
  { id: "s2", title: "Random session with Simon17", participants: ["Stefano", "Simon17"], beat: "nosignal", secs: 222, date: "3 days ago" },
  { id: "s3", title: "Solo — Purple Smoke", participants: ["Stefano"], beat: "purplesmoke", secs: 148, date: "5 days ago" },
  { id: "s4", title: "Friday Session", participants: ["Stefano", "FlowMike", "GiulioBars", "Andrea.wav"], beat: "concretedreams", secs: 612, date: "1 wk ago" },
];
export const SAVED_SESSIONS: Session[] = [
  { id: "x1", title: "Riko17 vs LeoBars", participants: ["Riko17", "LeoBars"], beat: "underground", secs: 405, date: "2 days ago" },
  { id: "x2", title: "Milan Cypher", participants: ["KappaMI", "AleMI", "MarcoFlow"], beat: "coldstreets", secs: 534, date: "4 days ago" },
  { id: "x3", title: "Jazz night", participants: ["FraFlow", "GVN"], beat: "latecheckout", secs: 298, date: "1 wk ago" },
];

export type Live = { id: string; title: string; participants: string[]; beat: string; viewers: number; waiting: string[]; open: boolean };
export const LIVES: Live[] = [
  { id: "l1", title: "Monday Cypher", participants: ["LucaRhyme", "MarcoFlow", "Riko17"], beat: "midnightrun", viewers: 184, waiting: ["Zeno", "RhymeKid", "Tommy94", "Nico99"], open: true },
  { id: "l2", title: "Drill Room", participants: ["KappaMI", "Anto.wav"], beat: "coldstreets", viewers: 126, waiting: ["AleMI", "GiulioBars"], open: true },
  { id: "l3", title: "Jazz & Bars", participants: ["FraFlow", "GVN", "FlowMike", "RhymeKid"], beat: "purplesmoke", viewers: 92, waiting: ["EdoBeat"], open: false },
  { id: "l4", title: "Old School Only", participants: ["Zeno", "Simon17"], beat: "brokenspeakers", viewers: 71, waiting: ["LeoBars", "Ciro.wav", "Matteo17"], open: true },
  { id: "l5", title: "Naples Underground", participants: ["Ciro.wav", "Anto.wav", "Tommy94"], beat: "underground", viewers: 58, waiting: [], open: true },
  { id: "l6", title: "Lo-Fi late night", participants: ["Andrea.wav", "Nico99"], beat: "neonalley", viewers: 34, waiting: ["Matteo17", "EdoBeat"], open: true },
];
export const LIVE_COMMENTS = [
  ["Zeno", "insane bar right here"], ["RhymeKid", "let's go Luca"], ["Tommy94", "crazy beat"], ["Nico99", "who's next?"],
  ["AleMI", "🔥🔥🔥"], ["GVN", "this slaps"], ["Ciro.wav", "insane double rhyme"], ["Matteo17", "super clean flow"],
  ["EdoBeat", "again!!"], ["Anto.wav", "top-tier scheme"],
] as const;

export const NOTIFICATIONS = [
  { id: "n1", user: "LucaRhyme", text: "started following you", time: "2m", unread: true },
  { id: "n2", user: "MarcoFlow", text: "saved your session", time: "18m", unread: true },
  { id: "n3", user: "nox", text: "released a new beat: MIDNIGHT RUN", time: "1h", unread: true },
  { id: "n4", user: "GiulioBars", text: "added you as a Buddy", time: "3h", unread: false },
  { id: "n5", user: "Riko17", text: "started a Live Beat Room", time: "5h", unread: false },
  { id: "n6", user: "Beat Room", text: "Your session received 128 new plays", time: "Yesterday", unread: false },
  { id: "n7", user: "FlowMike", text: "invited you to a Beat Room", time: "Yesterday", unread: false },
  { id: "n8", user: "mattybeats", text: "released RED LIGHTS", time: "2d", unread: false },
  { id: "n9", user: "FraFlow", text: "commented on your session: “sick rhyme schemes”", time: "3d", unread: false },
];

export const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const kfmt = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n)).replace(".", ",");
export const turnSecs = (bars: number, bpm: number) => Math.round((bars * 4 * 60) / bpm);
export const durSecs = (d: string) => { const [m, s] = d.split(":"); return Number(m) * 60 + Number(s); };

// Compatibility alias for stale cached modules
export const FREESTYLERS = USERS;
