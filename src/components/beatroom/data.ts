export type Beat = { id: string; title: string; producer: string; bpm: number; genre: string };

export const BEATS: Beat[] = [
  { id: "nosignal", title: "NO SIGNAL", producer: "@prodleo", bpm: 92, genre: "Boom Bap" },
  { id: "nightline", title: "NIGHTLINE", producer: "@kairo.wav", bpm: 88, genre: "Lo-Fi" },
  { id: "rosso", title: "ROSSO", producer: "@mattybeats", bpm: 98, genre: "Trap" },
  { id: "underground", title: "UNDERGROUND", producer: "@fra808", bpm: 86, genre: "Boom Bap" },
  { id: "sidewalk", title: "SIDEWALK", producer: "@junobeats", bpm: 90, genre: "Jazz Rap" },
  { id: "northside", title: "NORTHSIDE", producer: "@niko.prod", bpm: 94, genre: "Drill" },
  { id: "afterhours", title: "AFTER HOURS", producer: "@rvn", bpm: 82, genre: "Lo-Fi" },
  { id: "backseat", title: "BACKSEAT", producer: "@ale.wav", bpm: 104, genre: "Old School" },
];

export const PLAYLISTS = [
  { id: "p1", title: "Night Sessions", author: "12 beat" },
  { id: "p2", title: "Old School Pack", author: "18 beat" },
  { id: "p3", title: "Chill Freestyle", author: "9 beat" },
  { id: "p4", title: "Milano Nights", author: "14 beat" },
  { id: "p5", title: "Red Room", author: "7 beat" },
  { id: "p6", title: "Underground", author: "21 beat" },
];

export const GENRES = ["Boom Bap", "Trap", "Drill", "Jazz Rap", "Lo-Fi", "Old School"];

export const RANKING = [
  ["Riko17", 4820], ["Anto.wav", 4510], ["KappaMI", 4275], ["LeoBars", 3990], ["GVN", 3740],
  ["FraFlow", 3515], ["Tommy94", 3280], ["RhymeKid", 3055], ["Zeno", 2890], ["Ciro.wav", 2710],
] as const;

export const FREESTYLERS = [
  { name: "Simon17", info: "Old School · Milano" },
  { name: "Riko17", info: "Boom Bap · Roma" },
  { name: "Anto.wav", info: "Trap · Napoli" },
  { name: "KappaMI", info: "Drill · Milano" },
  { name: "LeoBars", info: "Boom Bap · Torino" },
  { name: "FraFlow", info: "Jazz Rap · Bologna" },
  { name: "RhymeKid", info: "Lo-Fi · Firenze" },
  { name: "Zeno", info: "Old School · Bari" },
];

export const PRODUCERS = [
  { name: "prodleo", info: "NO SIGNAL · 42 beat" },
  { name: "kairo.wav", info: "NIGHTLINE · 31 beat" },
  { name: "mattybeats", info: "ROSSO · 58 beat" },
  { name: "fra808", info: "UNDERGROUND · 27 beat" },
  { name: "junobeats", info: "SIDEWALK · 19 beat" },
  { name: "niko.prod", info: "NORTHSIDE · 36 beat" },
  { name: "rvn", info: "AFTER HOURS · 23 beat" },
  { name: "ale.wav", info: "BACKSEAT · 40 beat" },
];

export const BUDDIES = [
  { name: "Andrea.wav", online: true },
  { name: "Matteo17", online: true },
  { name: "LeoBars", online: false },
  { name: "Nico99", online: true },
  { name: "FraFlow", online: true },
  { name: "AleMI", online: false },
  { name: "Tommy.wav", online: true },
  { name: "EdoBeat", online: false },
  { name: "Luca98", online: true },
  { name: "MarcoFlow", online: false },
];

export const ROOM_BEATS = BEATS.slice(0, 4);
