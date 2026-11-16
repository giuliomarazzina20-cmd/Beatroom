import { registerMicOwner } from "./mic-registry";
import { useEffect, useRef, useState } from "react";
import { switchCameraStream, type Facing } from "./camera-switch";

/** Why the camera could not start — each case gets its own message. */
export type CamError = "unsupported" | "insecure" | "denied" | "notfound" | "busy" | "unknown";

export const CAM_MSG: Record<CamError, string> = {
  unsupported: "Camera is not supported in this browser.",
  insecure: "Camera needs a secure (https) connection.",
  denied: "Camera access is blocked.",
  notfound: "No camera was found on this device.",
  busy: "The camera may be in use by another app.",
  unknown: "Camera couldn't start. Try again.",
};

export function camHelp(): string {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return "On iPhone: Settings › Safari › Camera › Allow, then reload Beat Room. If you use the Home Screen app, check Settings › Beat Room.";
  if (/Android/.test(ua)) return "Tap the lock icon next to the address, open Permissions and allow Camera, then reload.";
  return "Click the camera or lock icon in the address bar, allow Camera for this site, then reload.";
}

function classify(e: unknown): CamError {
  const n = (e as { name?: string })?.name ?? "";
  if (n === "NotAllowedError" || n === "SecurityError" || n === "PermissionDeniedError") return "denied";
  if (n === "NotFoundError" || n === "DevicesNotFoundError" || n === "OverconstrainedError") return "notfound";
  if (n === "NotReadableError" || n === "TrackStartError" || n === "AbortError") return "busy";
  return "unknown";
}

/**
 * Live front camera (video only). Keeps the stream open while `on` is true and
 * stops every track when turned off or unmounted — no LED left on, no duplicates.
 */
export function useCamera(on: boolean) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<CamError | null>(null);
  const [nonce, setNonce] = useState(0);
  const cur = useRef<MediaStream | null>(null);
  const generation = useRef(0);
  const facingRef = useRef<Facing>("user");
  const [facing, setFacing] = useState<Facing>("user");
  const [switching, setSwitching] = useState(false);
  const switchBusy = useRef(false);
  const flip = async () => {
    const previous = cur.current;
    if (!on || !previous || switchBusy.current) return false;
    switchBusy.current = true; setSwitching(true);
    const request = generation.current;
    try {
      const result = await switchCameraStream(previous, facingRef.current, navigator.mediaDevices);
      if (generation.current !== request) { result.stream.getTracks().forEach((t) => t.stop()); return false; }
      cur.current = result.stream;
      facingRef.current = result.facing; setFacing(result.facing);
      setStream(result.stream); setError(null);
      // Give existing WebRTC replaceTrack effects time to attach the new track.
      window.setTimeout(() => previous.getTracks().forEach((t) => t.stop()), 500);
      return result.switched;
    } catch (e) {
      if (generation.current === request && previous.getVideoTracks().every((t) => t.readyState === "ended")) { setStream(null); setError(classify(e)); }
      return false;
    } finally { switchBusy.current = false; setSwitching(false); }
  };
  useEffect(() => {
    generation.current += 1;
    if (!on) return;
    let alive = true;
    setError(null);
    if (typeof window !== "undefined" && !window.isSecureContext) { setError("insecure"); return; }
    if (!navigator.mediaDevices?.getUserMedia) { setError("unsupported"); return; }
    (async () => {
      let st: MediaStream | null = null;
      try {
        st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facingRef.current, width: { ideal: 1280 }, height: { ideal: 720 } } });
      } catch (e) {
        // Retry with the loosest constraints before giving up (some devices reject facingMode/size)
        const k = classify(e);
        if (k === "notfound" || k === "unknown") { try { st = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); } catch (e2) { if (alive) setError(classify(e2)); return; } }
        else { if (alive) setError(k); return; }
      }
      if (!alive) { st.getTracks().forEach((t) => t.stop()); return; }
      cur.current = st; setStream(st);
      const actual = st.getVideoTracks()[0]?.getSettings().facingMode;
      if (actual === "user" || actual === "environment") { facingRef.current = actual; setFacing(actual); }
    })();
    return () => {
      alive = false;
      generation.current += 1;
      cur.current?.getTracks().forEach((t) => t.stop());
      cur.current = null; setStream(null);
    };
  }, [on, nonce]);
  return { stream, error, facing, switching, flip, retry: () => setNonce((n) => n + 1) };
}

/** Live microphone for real rooms. Opened once while `on`, stopped on leave. Mute = track.enabled. */
export function useMic(on: boolean, muted: boolean) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<CamError | null>(null);
  useEffect(() => {
    if (!on) return;
    let alive = true; let st: MediaStream | null = null;
    if (!navigator.mediaDevices?.getUserMedia) { setError("unsupported"); return; }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false, channelCount: 1 }, video: false })
      .then((s) => { if (!alive) { s.getTracks().forEach((t) => t.stop()); return; } st = s; registerMicOwner(s); setStream(s); })
      .catch((e) => { if (alive) setError(classify(e)); });
    return () => { alive = false; st?.getTracks().forEach((t) => t.stop()); setStream(null); };
  }, [on]);
  useEffect(() => { stream?.getAudioTracks().forEach((t) => { t.enabled = !muted; }); }, [stream, muted]);
  return { stream, error };
}
