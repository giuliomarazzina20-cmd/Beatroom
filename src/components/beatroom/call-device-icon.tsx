import { Mic, Video } from "lucide-react";

/** Same device silhouette in controls and passive status; only the slash is red. */
export function CallDeviceIcon({ device, off = false, indicator = false }: { device: "camera" | "microphone"; off?: boolean; indicator?: boolean }) {
  const Icon = device === "camera" ? Video : Mic;
  const label = device === "camera" ? "Camera off" : "Microphone off";
  return <span className="relative inline-flex h-full w-full shrink-0 items-center justify-center text-foreground" role={indicator ? "img" : undefined} aria-label={indicator ? label : undefined} aria-hidden={indicator ? undefined : true}>
    <Icon className="!h-full !w-full" />
    {off && <svg aria-hidden="true" viewBox="0 0 24 24" className="absolute inset-0 h-full w-full text-primary" fill="none"><path d="M3 3L21 21" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>}
  </span>;
}