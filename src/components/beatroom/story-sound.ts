import { useEffect, useRef, useState } from "react";
import type { StoryBeat } from "@/lib/story-composition";
import { audioUrl } from "./audio";
import { supabase } from "@/integrations/supabase/client";

/** Called synchronously from the opening tap, before fetching private story media. */
export function unlockStorySound() {
  const context = new AudioContext();
  void context.resume().catch(() => { /* The viewer retains a manual audio fallback. */ });
  const source = context.createBufferSource();
  source.buffer = context.createBuffer(1, 1, context.sampleRate);
  source.connect(context.destination); source.start();
  source.onended = () => source.disconnect();
  return context;
}

export async function decodeStoryBeat(id: string, context: AudioContext, signal?: AbortSignal) {
  const { data, error } = await supabase.from("beats").select("audio_path,producer_id").eq("id", id).maybeSingle();
  if (error || !data?.audio_path || data.audio_path.split("/")[0] !== data.producer_id) throw new Error("This beat is unavailable.");
  const url = await audioUrl(data.audio_path); if (!url) throw new Error("Beat audio unavailable. Retry.");
  const response = await fetch(url, { ...(signal ? { signal } : {}) }); if (!response.ok) throw new Error("Couldn't load this beat. Retry.");
  return context.decodeAudioData(await response.arrayBuffer());
}

/** One local source tied to the Story media clock; never touches the shared beat player. */
export function useStorySound(beat: StoryBeat | null, playing: boolean, muted: boolean, time: React.RefObject<number>, audioContext?: AudioContext | null) {
  const [error, setError] = useState<string | null>(null), [ready, setReady] = useState(false);
  const ctx = useRef<AudioContext | null>(null), buffer = useRef<AudioBuffer | null>(null), source = useRef<AudioBufferSourceNode | null>(null), gain = useRef<GainNode | null>(null);
  const stop = () => { try { source.current?.stop(); } catch { /* already stopped */ } source.current?.disconnect(); gain.current?.disconnect(); source.current = null; gain.current = null; };
  useEffect(() => {
    setReady(false); setError(null); buffer.current = null;
    if (!beat) return;
    const c = audioContext ?? new AudioContext(); ctx.current = c;
    const controller = new AbortController(); let live = true;
    void decodeStoryBeat(beat.id, c, controller.signal).then(b => { if (live) { buffer.current = b; setReady(true); } }).catch(e => { if (live) setError(e instanceof Error ? e.message : "Beat unavailable"); });
    return () => { live = false; controller.abort(); stop(); gain.current?.disconnect(); buffer.current = null; ctx.current = null; if (!audioContext) void c.close(); };
  }, [beat?.id, audioContext]);
  useEffect(() => {
    stop(); if (!beat || !playing || muted || !ready || !ctx.current || !buffer.current) return;
    const c = ctx.current, b = buffer.current; let frame = 0, live = true, origin = 0;
    const tick = () => {
      if (!live) return;
      const t = time.current;
      if (document.visibilityState !== "visible" || t >= beat.duration) stop();
      else if (!source.current || Math.abs((c.currentTime - origin) - t) > .2) {
        stop(); const offset = beat.start + Math.max(0, t), duration = Math.min(beat.duration - t, b.duration - offset);
        if (duration > 0 && c.state === "running") { const src = c.createBufferSource(), g = c.createGain(); src.buffer = b; g.gain.value = beat.volume; src.connect(g); g.connect(c.destination); src.start(0, offset, duration); source.current = src; gain.current = g; origin = c.currentTime - t; }
      }
      frame = requestAnimationFrame(tick);
    };
    void c.resume().then(() => { if (live) frame = requestAnimationFrame(tick); }).catch(() => setError("Tap Play to enable beat audio."));
    return () => { live = false; cancelAnimationFrame(frame); stop(); };
  }, [playing, muted, ready, beat?.start, beat?.duration, beat?.volume]);
  return { ready, error, resume: () => ctx.current?.resume() };
}