/** Live microphone streams owned by freestyle/call features; voice messages must not take the mic from them. */
const owners = new Set<MediaStream>();
export function registerMicOwner(stream: MediaStream) { owners.add(stream); }
export function otherMicActive(except?: MediaStream | null) {
  for (const s of owners) {
    if (s === except) continue;
    if (s.getAudioTracks().some((t) => t.readyState === "live")) return true;
    owners.delete(s);
  }
  return false;
}
