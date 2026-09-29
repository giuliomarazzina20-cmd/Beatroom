export type Beat = {
  id: string; title: string; producer: string; bpm: number; genre: string; mood: string; duration: string;
};

const B = (title: string, producer: string, bpm: number, genre: string, mood: string, duration: string): Beat => ({
  id: title.toLowerCase().replace(/[^a-z0-9]/g, ""), title: title.toUpperCase(), producer, bpm, genre, mood, duration,
});

export const BEATS: Beat[] = [
  B("Midnight Run", "@nox", 92, "Boom Bap", "Notturno", "3:12"),
  B("No Signal", "@prodleo", 92, "Boom Bap", "Cupo", "2:58"),
  B("Nightline", "@kairo.wav", 88, "Lo-Fi", "Chill", "3:24"),
  B("Rosso", "@mattybeats", 98, "Trap", "Aggressivo", "2:46"),
  B("Underground", "@fra808", 86, "Boom Bap", "Grezzo", "3:05"),
  B("Concrete Dreams", "@nox", 90, "Old School", "Nostalgico", "3:30"),
  B("Purple Smoke", "@junobeats", 84, "Jazz Rap", "Morbido", "3:18"),
  B("After Hours", "@rvn", 82, "Lo-Fi", "Notturno", "2:52"),
  B("Red Lights", "@mattybeats", 140, "Drill", "Teso", "2:40"),
  B("Last Train", "@kairo.wav", 94, "Boom Bap", "Malinconico", "3:08"),
  B("Cold Streets", "@niko.prod", 142, "Drill", "Freddo", "2:36"),
  B("No Mercy", "@fra808", 96, "Trap", "Aggressivo", "2:44"),
  B("City Echo", "@prodleo", 90, "Jazz Rap", "Urbano", "3:14"),
  B("Broken Speakers", "@ale.wav", 100, "Old School", "Sporco", "3:02"),
  B("Neon Alley", "@junobeats", 88, "Lo-Fi", "Sognante", "3:20"),
  B("Backseat Flow", "@ale.wav", 104, "Old School", "Groove", "2:55"),
  B("Late Checkout", "@rvn", 86, "Jazz Rap", "Rilassato", "3:26"),
  B("Zero Gravity", "@niko.prod", 144, "Trap", "Spaziale", "2:48"),
  B("Sidewalk", "@junobeats", 90, "Jazz Rap", "Solare", "3:00"),
  B("Northside", "@niko.prod", 94, "Drill", "Scuro", "2:50"),
];

export const beatById = (id: string) => BEATS.find((b) => b.id === id)!;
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
  { name: "nox", bio: "Boom bap notturno da Milano. Campioni polverosi, batterie pesanti.", followers: 18400, following: 212, plays: 1_240_000, uses: 8920 },
  { name: "prodleo", bio: "Beat per chi chiude gli occhi e parte. Torino.", followers: 12900, following: 180, plays: 910_000, uses: 6410 },
  { name: "kairo.wav", bio: "Lo-fi e boom bap. Vinili, pioggia, 88 BPM.", followers: 9800, following: 305, plays: 640_000, uses: 4120 },
  { name: "mattybeats", bio: "Trap e drill. Rosso è il mio colore.", followers: 15200, following: 98, plays: 1_080_000, uses: 7300 },
  { name: "fra808", bio: "808 e cemento. Napoli underground.", followers: 7600, following: 144, plays: 480_000, uses: 3380 },
  { name: "junobeats", bio: "Jazz rap, chitarre calde, groove morbidi.", followers: 6900, following: 260, plays: 420_000, uses: 2950 },
  { name: "niko.prod", bio: "Drill e trap spaziale. Bologna.", followers: 8800, following: 121, plays: 560_000, uses: 3710 },
  { name: "rvn", bio: "After hours only. Suoni per le 3 di notte.", followers: 5400, following: 77, plays: 330_000, uses: 2210 },
  { name: "ale.wav", bio: "Old school vibes, sample soul.", followers: 6100, following: 190, plays: 390_000, uses: 2600 },
];
export const producerByName = (n: string) => PRODUCERS.find((p) => p.name === n.replace("@", ""))!;

export type UserP = { name: string; city: string; bio: string; followers: number; following: number; buddies: number; hours: number; sessions: number; genres: string[] };
const U = (name: string, city: string, genres: string[], i: number): UserP => ({
  name, city, genres,
  bio: `Freestyler da ${city}. ${genres[0]} nel sangue, sempre pronto a una Beat Room.`,
  followers: 3200 - i * 211, following: 140 + i * 13, buddies: 12 + (i % 9), hours: 96 - i * 6, sessions: 410 - i * 27,
});
export const USERS: UserP[] = [
  U("Riko17", "Roma", ["Boom Bap", "Old School"], 0),
  U("Anto.wav", "Napoli", ["Trap", "Drill"], 1),
  U("KappaMI", "Milano", ["Drill"], 2),
  U("LeoBars", "Torino", ["Boom Bap"], 3),
  U("GVN", "Genova", ["Jazz Rap"], 4),
  U("FraFlow", "Bologna", ["Jazz Rap", "Lo-Fi"], 5),
  U("Tommy94", "Verona", ["Trap"], 6),
  U("RhymeKid", "Firenze", ["Lo-Fi"], 7),
  U("Zeno", "Bari", ["Old School"], 8),
  U("Ciro.wav", "Napoli", ["Boom Bap"], 9),
  U("Simon17", "Milano", ["Old School", "Boom Bap"], 5),
  U("LucaRhyme", "Roma", ["Boom Bap"], 3),
  U("MarcoFlow", "Milano", ["Trap"], 6),
  U("FlowMike", "Padova", ["Jazz Rap"], 7),
  U("GiulioBars", "Parma", ["Drill"], 8),
  U("Andrea.wav", "Pisa", ["Lo-Fi"], 9),
  U("Matteo17", "Bergamo", ["Boom Bap"], 4),
  U("Nico99", "Cagliari", ["Old School"], 6),
  U("AleMI", "Milano", ["Trap"], 7),
  U("EdoBeat", "Trento", ["Jazz Rap"], 8),
  U("Tommy.wav", "Lecce", ["Drill"], 9),
];
export const userByName = (n: string) => USERS.find((u) => u.name === n) ?? U(n, "Italia", ["Boom Bap"], 5);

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
  { id: "s1", title: "Sessione con LucaRhyme e MarcoFlow", participants: ["Stefano", "LucaRhyme", "MarcoFlow"], beat: "midnightrun", secs: 381, date: "Ieri" },
  { id: "s2", title: "Random con Simon17", participants: ["Stefano", "Simon17"], beat: "nosignal", secs: 222, date: "3 giorni fa" },
  { id: "s3", title: "Solo — Purple Smoke", participants: ["Stefano"], beat: "purplesmoke", secs: 148, date: "5 giorni fa" },
  { id: "s4", title: "Sessione del venerdì", participants: ["Stefano", "FlowMike", "GiulioBars", "Andrea.wav"], beat: "concretedreams", secs: 612, date: "1 sett. fa" },
];
export const SAVED_SESSIONS: Session[] = [
  { id: "x1", title: "Riko17 vs LeoBars", participants: ["Riko17", "LeoBars"], beat: "underground", secs: 405, date: "2 giorni fa" },
  { id: "x2", title: "Cypher Milano", participants: ["KappaMI", "AleMI", "MarcoFlow"], beat: "coldstreets", secs: 534, date: "4 giorni fa" },
  { id: "x3", title: "Jazz night", participants: ["FraFlow", "GVN"], beat: "latecheckout", secs: 298, date: "1 sett. fa" },
];

export type Live = { id: string; title: string; participants: string[]; beat: string; viewers: number; waiting: string[]; open: boolean };
export const LIVES: Live[] = [
  { id: "l1", title: "Cypher del lunedì", participants: ["LucaRhyme", "MarcoFlow", "Riko17"], beat: "midnightrun", viewers: 184, waiting: ["Zeno", "RhymeKid", "Tommy94", "Nico99"], open: true },
  { id: "l2", title: "Drill Room", participants: ["KappaMI", "Anto.wav"], beat: "coldstreets", viewers: 126, waiting: ["AleMI", "GiulioBars"], open: true },
  { id: "l3", title: "Jazz & Bars", participants: ["FraFlow", "GVN", "FlowMike", "RhymeKid"], beat: "purplesmoke", viewers: 92, waiting: ["EdoBeat"], open: false },
  { id: "l4", title: "Old School Only", participants: ["Zeno", "Simon17"], beat: "brokenspeakers", viewers: 71, waiting: ["LeoBars", "Ciro.wav", "Matteo17"], open: true },
  { id: "l5", title: "Napoli Underground", participants: ["Ciro.wav", "Anto.wav", "Tommy94"], beat: "underground", viewers: 58, waiting: [], open: true },
  { id: "l6", title: "Lo-Fi late night", participants: ["Andrea.wav", "Nico99"], beat: "neonalley", viewers: 34, waiting: ["Matteo17", "EdoBeat"], open: true },
];
export const LIVE_COMMENTS = [
  ["Zeno", "questa barra assurda"], ["RhymeKid", "vai Luca"], ["Tommy94", "beat fortissimo"], ["Nico99", "chi entra dopo?"],
  ["AleMI", "🔥🔥🔥"], ["GVN", "questa spacca"], ["Ciro.wav", "rima doppia pazzesca"], ["Matteo17", "flow pulitissimo"],
  ["EdoBeat", "ancora!!"], ["Anto.wav", "incastro top"],
] as const;

export const NOTIFICATIONS = [
  { id: "n1", user: "LucaRhyme", text: "ha iniziato a seguirti", time: "2 min", unread: true },
  { id: "n2", user: "MarcoFlow", text: "ha salvato la tua sessione", time: "18 min", unread: true },
  { id: "n3", user: "nox", text: "ha pubblicato un nuovo beat: MIDNIGHT RUN", time: "1 h", unread: true },
  { id: "n4", user: "GiulioBars", text: "ti ha aggiunto ai Buddy", time: "3 h", unread: false },
  { id: "n5", user: "Riko17", text: "ha iniziato una Beat Room Live", time: "5 h", unread: false },
  { id: "n6", user: "Beat Room", text: "La tua sessione ha ricevuto 128 nuovi ascolti", time: "Ieri", unread: false },
  { id: "n7", user: "FlowMike", text: "ti ha invitato in una Beat Room", time: "Ieri", unread: false },
  { id: "n8", user: "mattybeats", text: "ha pubblicato RED LIGHTS", time: "2 g", unread: false },
  { id: "n9", user: "FraFlow", text: "ha commentato la tua sessione: “che incastri”", time: "3 g", unread: false },
];

export const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const kfmt = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n)).replace(".", ",");
export const turnSecs = (bars: number, bpm: number) => Math.round((bars * 4 * 60) / bpm);
export const durSecs = (d: string) => { const [m, s] = d.split(":"); return Number(m) * 60 + Number(s); };

// Compatibility alias for stale cached modules
export const FREESTYLERS = USERS;
