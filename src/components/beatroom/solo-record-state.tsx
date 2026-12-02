import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { readSoloSettings, SOLO_DEFAULTS, SoloAudioEngine, type SoloLifecycle, type SoloSettings } from "./solo-audio";
import { insertTake, selectedSoloTakes, type SoloTake } from "./solo-take";
import { clearSaveCache } from "./solo-save";
export type { SoloTake };

type SoloState = {
  engine: SoloAudioEngine; settings: SoloSettings; update: (v: Partial<SoloSettings>) => void;
  lifecycle: SoloLifecycle; error: string | null; setError: (v: string | null) => void;
  /** One Record session: an ordered collection of finalized takes plus the take open in Review. */
  sessionId: string;
  takes: SoloTake[];
  openTakeId: string | null;
  /** The take currently open in Review (derived from openTakeId). */
  take: SoloTake | null;
  /** Adds a finalized take once; with replaceId a successful retake replaces that take in place. */
  addTake: (t: SoloTake, replaceId?: string | null) => void;
  updateTake: (t: SoloTake) => void;
  patchTake: (id: string, patch: Partial<SoloTake>) => void;
  selectedTakes: ReturnType<typeof selectedSoloTakes>;
  removeTake: (id: string) => void;
  openReview: (id: string | null) => void;
  /** Take being redone; the previous take stays until the replacement finalizes successfully. */
  retakeId: string | null;
  setRetakeId: (id: string | null) => void;
  resetSession: () => void;
  /** Live Recording mix, kept for the whole session; a new session starts from SOLO_SESSION_MIX. */
  mix: SoloLiveMix;
  setMix: (m: SoloLiveMix) => void;
};
export type SoloLiveMix = { beat: number; voice: number; mic: number };
/** "Hear your voice" starts at zero; mic is the independent recording gain. */
export const SOLO_SESSION_MIX: SoloLiveMix = { beat: 1, voice: 0, mic: 1 };
const Context = createContext<SoloState | null>(null);
const newSessionId = () => globalThis.crypto?.randomUUID?.() ?? `session-${Date.now()}`;

export function SoloRecordProvider({ uid, active, children }: { uid: string | null; active: boolean; children: ReactNode }) {
  const [engine] = useState(() => new SoloAudioEngine());
  const [settings, setSettings] = useState<SoloSettings>({ ...SOLO_DEFAULTS });
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [lifecycle, setLifecycle] = useState<SoloLifecycle>("idle");
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState(newSessionId);
  const [takes, setTakes] = useState<SoloTake[]>([]);
  const [openTakeId, setOpenTakeId] = useState<string | null>(null);
  const [retakeId, setRetakeId] = useState<string | null>(null);
  const [mix, setMix] = useState<SoloLiveMix>({ ...SOLO_SESSION_MIX });
  const activeRef = useRef(active); activeRef.current = active;
  const resetSession = useCallback(() => { setSessionId(newSessionId()); setTakes([]); setOpenTakeId(null); setRetakeId(null); setMix({ ...SOLO_SESSION_MIX }); clearSaveCache(); }, []);
  useEffect(() => { setSettings(uid ? readSoloSettings(uid) : { ...SOLO_DEFAULTS }); setLoadedFor(uid); setError(null); resetSession(); engine.dispose(); }, [uid, engine, resetSession]);
  useEffect(() => {
    if (!uid || loadedFor !== uid) return;
    try { localStorage.setItem(`br_solo:${uid}`, JSON.stringify(settings)); } catch { /* device storage unavailable */ }
  }, [uid, loadedFor, settings]);
  useEffect(() => {
    engine.onState = setLifecycle;
    engine.onDisconnect = () => setError("Your microphone disconnected. Reconnect it and tap Try again.");
    // Audio ownership can change during internal navigation; finalized drafts do not.
    // Only account changes or explicitly accepted exits end the session.
    if (!active) { engine.dispose(); setError(null); }
    const devices = navigator.mediaDevices;
    const change = () => { if (activeRef.current && engine.mic && !engine.mic.active) engine.onDisconnect(); };
    devices?.addEventListener("devicechange", change);
    return () => devices?.removeEventListener("devicechange", change);
  }, [engine, active, resetSession]);
  useEffect(() => () => engine.dispose(), [engine]);
  const addTake = useCallback((t: SoloTake, replaceId?: string | null) => {
    setTakes((list) => insertTake(list, t, replaceId));
    if (t.status === "ready") setOpenTakeId(t.id);
  }, []);
  const updateTake = useCallback((t: SoloTake) => setTakes((list) => list.map((x) => (x.id === t.id ? t : x))), []);
  const patchTake = useCallback((id: string, patch: Partial<SoloTake>) => setTakes((list) => list.map((t) => t.id === id ? { ...t, ...patch, id: t.id } : t)), []);
  const removeTake = useCallback((id: string) => { clearSaveCache(id); setTakes((list) => list.filter((x) => x.id !== id)); setOpenTakeId((open) => (open === id ? null : open)); }, []);
  const take = takes.find((t) => t.id === openTakeId) ?? null;
  return <Context.Provider value={{ engine, settings, update: (v) => setSettings((s) => ({ ...s, ...v })), lifecycle, error, setError, sessionId, takes, openTakeId, take, addTake, updateTake, patchTake, selectedTakes: selectedSoloTakes(takes), removeTake, openReview: setOpenTakeId, retakeId, setRetakeId, resetSession, mix, setMix }}>{children}</Context.Provider>;
}
export function useSoloRecord() { const value = useContext(Context); if (!value) throw new Error("Solo recording provider is missing"); return value; }
