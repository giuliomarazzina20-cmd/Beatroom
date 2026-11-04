import { phaseLabel, type SavePhase } from "./solo-save";

/** Percent belongs only to the reported encoding phase, never to the whole save. */
export function SoloSaveProgress({ phase, progress }: { phase: SavePhase; progress?: number | undefined }) {
  const measured = progress !== undefined && Number.isFinite(progress);
  const percent = Math.max(0, Math.min(100, Math.floor((progress ?? 0) * 100)));
  return <div role="status" aria-live="polite">
    <p className="text-sm font-semibold">{phaseLabel(phase)}{measured ? ` ${percent}% of encoding` : ""}</p>
    <div role="progressbar" aria-label={phaseLabel(phase)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={measured ? percent : undefined} className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2">
      <div className={measured ? "h-full rounded-full bg-primary" : "h-full w-1/3 animate-indeterminate rounded-full bg-primary"} style={measured ? { width: `${percent}%` } : undefined} />
    </div>
  </div>;
}