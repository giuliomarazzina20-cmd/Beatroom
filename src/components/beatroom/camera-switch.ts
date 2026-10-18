export type Facing = "user" | "environment";

/** Switch only video capture. On single-camera-at-a-time devices restore the
 * original camera if opening the other camera fails after releasing it. */
export async function switchCameraStream(current: MediaStream, facing: Facing, media: Pick<MediaDevices, "getUserMedia" | "enumerateDevices">) {
  const next: Facing = facing === "user" ? "environment" : "user";
  const open = (video: MediaTrackConstraints) => media.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, ...video } });
  try {
    return { stream: await open({ facingMode: { exact: next } }), facing: next, switched: true };
  } catch (error) {
    const kind = (error as { name?: string }).name;
    const devices = await media.enumerateDevices().catch(() => []);
    const oldId = current.getVideoTracks()[0]?.getSettings().deviceId;
    const target = devices.find((d) => d.kind === "videoinput" && d.deviceId !== oldId && (next === "environment" ? /back|rear|environment/i : /front|user|face/i).test(d.label));
    // Never guess an unrelated camera when no rear camera is available.
    if (target) {
      try { return { stream: await open({ deviceId: { exact: target.deviceId } }), facing: next, switched: true }; }
      catch (e) { if (!["NotReadableError", "TrackStartError", "AbortError"].includes((e as { name?: string }).name ?? "")) throw e; }
    } else if (!["NotReadableError", "TrackStartError", "AbortError"].includes(kind ?? "")) throw error;
    current.getVideoTracks().forEach((t) => t.stop());
    try {
      return { stream: await open(target ? { deviceId: { exact: target.deviceId } } : { facingMode: { exact: next } }), facing: next, switched: true };
    } catch {
      return { stream: await open(oldId ? { deviceId: { exact: oldId } } : { facingMode: facing }), facing, switched: false };
    }
  }
}