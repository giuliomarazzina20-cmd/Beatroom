import { useEffect, useRef } from "react";
import { signalLevel, type SoloAudioEngine } from "./solo-audio";
import { inputClipUntil, inputSegments, INPUT_SEGMENTS } from "./solo-input-level";

export function SoloInputMeter({ engine }: { engine: SoloAudioEngine }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const bar = element.querySelector<HTMLElement>("[role=meter]");
    const reading = element.querySelector<HTMLElement>("[data-input-reading]");
    const clip = element.querySelector<HTMLElement>("[data-input-clip]");
    const segments = Array.from(element.querySelectorAll<HTMLElement>("[data-input-segment]"));
    if (!bar || !reading || !clip) return;
    let frame = 0, last = -Infinity, clipUntil = 0;
    let samples = new Float32Array(0);
    const tick = (now: number) => {
      // Read at most 30 times/second; update only this meter, never React's screen tree.
      if (now - last >= 1000 / 30) {
        last = now;
        const analyser = engine.micAnalyser;
        const track = engine.mic?.getAudioTracks().find((t) => t.readyState === "live");
        const available = !!analyser && !!track && track.enabled && !track.muted && engine.context?.state === "running";
        let db = -60, active = 0;
        if (available && analyser) {
          if (samples.length !== analyser.fftSize) samples = new Float32Array(analyser.fftSize);
          analyser.getFloatTimeDomainData(samples);
          const level = signalLevel(samples);
          db = level.db; active = inputSegments(db);
          // Shared signalLevel threshold: absolute sample peak >= 0.98 (~−0.18 dBFS).
          clipUntil = inputClipUntil(level.clipping, now, clipUntil);
        } else clipUntil = 0;
        const text = available ? `${db.toFixed(1)} dBFS` : engine.context?.state === "suspended" ? "Audio paused" : "Mic unavailable";
        if (reading.textContent !== text) reading.textContent = text;
        bar.setAttribute("aria-valuenow", String(db));
        bar.setAttribute("aria-valuetext", text);
        segments.forEach((segment, i) => { segment.classList.toggle("bg-foreground", i < active); segment.classList.toggle("bg-surface-2", i >= active); });
        const clipping = available && now < clipUntil;
        clip.classList.toggle("text-destructive", clipping);
        clip.classList.toggle("text-muted-foreground", !clipping);
        clip.setAttribute("aria-label", clipping ? "Clip detected" : "No clipping");
        element.dataset['available'] = String(available);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame); // The shared audio engine stays alive.
  }, [engine]);
  return <div ref={root} data-input-meter className="mt-4 grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-xs">
    <span className="font-medium">Input</span>
    <div role="meter" aria-label="Microphone input" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={-60} aria-valuetext="Mic unavailable" className="grid h-5 min-w-0 grid-cols-[repeat(24,minmax(0,1fr))] items-center gap-0.5">
      {Array.from({ length: INPUT_SEGMENTS }, (_, i) => <span key={i} data-input-segment className="h-3 rounded-sm bg-surface-2" />)}
    </div>
    <span data-input-clip aria-label="No clipping" className="font-semibold text-muted-foreground">Clip</span>
    <span data-input-reading className="col-start-2 text-right tabular-nums text-muted-foreground">Mic unavailable</span>
  </div>;
}