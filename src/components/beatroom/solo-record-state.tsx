import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { readSoloSettings, SOLO_DEFAULTS, SoloAudioEngine, type SoloLifecycle, type SoloSettings } from "./solo-audio";

export type SoloTake = { beatId: string; elapsed: number; bars: number; words: string[]; capture: "pending-step-2b" };
type SoloState = { engine: SoloAudioEngine; settings: SoloSettings; update: (v: Partial<SoloSettings>) => void; lifecycle: SoloLifecycle; error: string | null; setError: (v: string | null) => void; take: SoloTake | null; setTake: (v: SoloTake | null) => void };
const Context = createContext<SoloState | null>(null);
export function SoloRecordProvider({ uid, active, children }: { uid: string | null; active: boolean; children: ReactNode }) {
  const [engine] = useState(() => new SoloAudioEngine());
  const [settings, setSettings] = useState<SoloSettings>({ ...SOLO_DEFAULTS });
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [lifecycle, setLifecycle] = useState<SoloLifecycle>("idle");
  const [error, setError] = useState<string | null>(null);
  const [take, setTake] = useState<SoloTake | null>(null);
  const activeRef = useRef(active); activeRef.current = active;
  useEffect(() => { setSettings(uid ? readSoloSettings(uid) : { ...SOLO_DEFAULTS }); setLoadedFor(uid); setError(null); setTake(null); engine.dispose(); }, [uid, engine]);
  useEffect(() => {
    if (!uid || loadedFor !== uid) return;
    try { localStorage.setItem(`br_solo:${uid}`, JSON.stringify(settings)); } catch { /* device storage unavailable */ }
  }, [uid, loadedFor, settings]);
  useEffect(() => {
    engine.onState = setLifecycle;
    engine.onDisconnect = () => setError("Your microphone disconnected. Reconnect it and tap Try again.");
    if (!active) { engine.dispose(); setError(null); setTake(null); }
    const devices = navigator.mediaDevices;
    const change = () => { if (activeRef.current && engine.mic && !engine.mic.active) engine.onDisconnect(); };
    devices?.addEventListener("devicechange", change);
    return () => devices?.removeEventListener("devicechange", change);
  }, [engine, active]);
  useEffect(() => () => engine.dispose(), [engine]);
  return <Context.Provider value={{ engine, settings, update: (v) => setSettings((s) => ({ ...s, ...v })), lifecycle, error, setError, take, setTake }}>{children}</Context.Provider>;
}
export function useSoloRecord() { const value = useContext(Context); if (!value) throw new Error("Solo recording provider is missing"); return value; }