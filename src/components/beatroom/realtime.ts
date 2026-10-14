import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/** Room invite sent between real accounts over the lobby channel. */
export type Invite = { id?: string; to: string; from: string; room: string; beat: string; bars: 4 | 8 | 16; turnOn: boolean };
export type Reply = { to: string; from: string; room: string; ok: boolean };
export type Lobby = {
  online: Set<string>;
  incoming: Invite | null;
  clearIncoming: () => void;
  show: (i: Invite) => void;
  sendInvite: (i: Invite) => void;
  cancelInvite: (to: string, room: string) => void;
  reply: (r: Reply) => void;
  onReply: (fn: (r: Reply) => void) => () => void;
};

const ICE: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];

/** Global presence (who is online) + invites. One channel per signed-in user. */
export function useLobby(username: string | undefined): Lobby {
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [incoming, setIncoming] = useState<Invite | null>(null);
  const ch = useRef<RealtimeChannel | null>(null);
  const replyFns = useRef(new Set<(r: Reply) => void>());
  useEffect(() => {
    if (!username) return;
    let c: RealtimeChannel | null = null;
    // Deferred so a quick mount/unmount (dev double-run) never reuses a closing channel
    const t = window.setTimeout(() => { c = supabase.channel("br-lobby", { config: { presence: { key: username } } });
    const cc = c;
    cc.on("presence", { event: "sync" }, () => setOnline(new Set(Object.keys(cc.presenceState()))))
      .on("broadcast", { event: "invite" }, ({ payload }) => { const p = payload as Invite; if (p.to === username) setIncoming(p); })
      .on("broadcast", { event: "cancel" }, ({ payload }) => { const p = payload as { to: string; room: string }; if (p.to === username) setIncoming((x) => (x?.room === p.room ? null : x)); })
      .on("broadcast", { event: "reply" }, ({ payload }) => { const p = payload as Reply; if (p.to === username) replyFns.current.forEach((f) => f(p)); })
      .subscribe((st) => { if (st === "SUBSCRIBED") void cc.track({ at: Date.now() }); });
    ch.current = c; }, 0);
    return () => { clearTimeout(t); ch.current = null; if (c) void supabase.removeChannel(c); };
  }, [username]);
  const send = useCallback((event: string, payload: unknown) => { void ch.current?.send({ type: "broadcast", event, payload }); }, []);
  return {
    online, incoming,
    clearIncoming: useCallback(() => setIncoming(null), []),
    show: useCallback((i: Invite) => setIncoming(i), []),
    sendInvite: useCallback((i: Invite) => send("invite", i), [send]),
    cancelInvite: useCallback((to: string, room: string) => send("cancel", { to, room }), [send]),
    reply: useCallback((r: Reply) => send("reply", r), [send]),
    onReply: useCallback((fn: (r: Reply) => void) => { replyFns.current.add(fn); return () => { replyFns.current.delete(fn); }; }, []),
  };
}

/** Shared room beat state: who controls the beat, which beat, playing or paused. rev = last-writer-wins. */
export type BeatState = { beat: string; playing: boolean; host: string; rev: number };

/** Room control messages (recording consent / indicator). */
export type Ctl = { from: string; t: "rec-ask" | "rec-ok" | "rec-no" | "rec-on" | "rec-off" };

type Signal = { from: string; to: string; sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit; cam?: boolean };

/**
 * Room presence + 1-to-1 video (no audio yet). The camera stream comes from useCamera
 * (owned by the room screen); here it is only attached to the peer connection with
 * replaceTrack, so toggling the camera never renegotiates or closes the call.
 */
export function useRoom(room: string | undefined, me: string, other: string | undefined, host: boolean, local: MediaStream | null, mic: MediaStream | null = null) {
  const [remoteAudio, setRemoteAudio] = useState<MediaStream | null>(null);
  const audioSender = useRef<RTCRtpSender | null>(null);
  const micRef = useRef(mic);
  micRef.current = mic;
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [remoteCam, setRemoteCam] = useState(true);
  const [present, setPresent] = useState<Set<string>>(new Set());
  const [left, setLeft] = useState(false);
  const [failed, setFailed] = useState(false);
  const senderRef = useRef<RTCRtpSender | null>(null);
  const sigRef = useRef<((s: Omit<Signal, "from" | "to">) => void) | null>(null);
  const [beatIn, setBeatIn] = useState<BeatState | null>(null);
  const beatRef = useRef<BeatState | null>(null);
  const chRef = useRef<RealtimeChannel | null>(null);
  const ctlFns = useRef(new Set<(p: Ctl) => void>());
  const localRef = useRef(local);
  localRef.current = local;
  useEffect(() => {
    if (!room || !other) return;
    let cleanup = () => {};
    const t = window.setTimeout(() => { cleanup = start(); }, 0);
    return () => { clearTimeout(t); cleanup(); };
    function start() {
    let alive = true, seen = false, offered = false;
    const pending: RTCIceCandidateInit[] = [];
    const pc = new RTCPeerConnection({ iceServers: ICE });
    // Only the host creates the transceivers; the guest reuses the ones from the offer
    // (Chrome/Safari never match pre-added transceivers, which left the audio unsent).
    if (host) {
      const tr = pc.addTransceiver("video", { direction: "sendrecv" });
      senderRef.current = tr.sender;
      const lt = localRef.current?.getVideoTracks()[0];
      if (lt) void tr.sender.replaceTrack(lt);
      const atr = pc.addTransceiver("audio", { direction: "sendrecv" });
      audioSender.current = atr.sender;
      const la = micRef.current?.getAudioTracks()[0];
      if (la) void atr.sender.replaceTrack(la);
    }
    const c = supabase.channel(`br-room-${room}`, { config: { presence: { key: me }, broadcast: { self: false } } });
    const other2 = other!;
    const sig = (s: Omit<Signal, "from" | "to">) => void c.send({ type: "broadcast", event: "signal", payload: { from: me, to: other, ...s } });
    sigRef.current = sig;
    chRef.current = c;
    pc.onicecandidate = (e) => { if (e.candidate) sig({ ice: e.candidate.toJSON() }); };
    pc.ontrack = (e) => { if (!alive) return; if (e.track.kind === "audio") { setRemoteAudio(new MediaStream([e.track])); return; } setRemote(new MediaStream([e.track])); setFailed(false); };
    pc.onconnectionstatechange = () => { if (alive && pc.connectionState === "failed") setFailed(true); };
    const offer = async () => {
      if (offered) return; offered = true;
      try { const o = await pc.createOffer(); await pc.setLocalDescription(o); sig({ sdp: o }); } catch (e) { console.warn("[room] offer", e); setFailed(true); }
    };
    c.on("presence", { event: "sync" }, () => {
      const keys = new Set(Object.keys(c.presenceState()));
      setPresent(keys);
      if (keys.has(other2)) { seen = true; setLeft(false); sig({ cam: !!localRef.current }); if (beatRef.current) void c.send({ type: "broadcast", event: "beat", payload: beatRef.current }); if (host) void offer(); }
      else if (seen) { setLeft(true); setRemote(null); setRemoteAudio(null); }
    }).on("broadcast", { event: "beat" }, ({ payload }) => {
      const b = payload as BeatState;
      if (!beatRef.current || b.rev > beatRef.current.rev) { beatRef.current = b; setBeatIn(b); }
    }).on("broadcast", { event: "ctl" }, ({ payload }) => {
      const p = payload as Ctl; if (p.from === other2) ctlFns.current.forEach((f) => f(p));
    }).on("broadcast", { event: "signal" }, async ({ payload }) => {
      const p = payload as Signal;
      if (p.to !== me || p.from !== other) return;
      try {
        if (typeof p.cam === "boolean") setRemoteCam(p.cam);
        if (p.sdp) {
          await pc.setRemoteDescription(p.sdp);
          while (pending.length) await pc.addIceCandidate(pending.shift()!);
          if (p.sdp.type === "offer") {
            for (const rt of pc.getTransceivers()) {
              const kind = rt.receiver.track?.kind; if (rt.mid == null && !rt.currentDirection) continue;
              rt.direction = "sendrecv";
              if (kind === "video") { senderRef.current = rt.sender; const l = localRef.current?.getVideoTracks()[0]; if (l) await rt.sender.replaceTrack(l); }
              else if (kind === "audio") { audioSender.current = rt.sender; const m = micRef.current?.getAudioTracks()[0]; if (m) await rt.sender.replaceTrack(m); }
            }
            const a = await pc.createAnswer(); await pc.setLocalDescription(a); sig({ sdp: a });
          }
        } else if (p.ice) {
          if (pc.remoteDescription) await pc.addIceCandidate(p.ice); else pending.push(p.ice);
        }
      } catch (e) { console.warn("[room] signal", e); }
    }).subscribe((st) => { if (st === "SUBSCRIBED") void c.track({ at: Date.now() }); });
    const failT = window.setTimeout(() => { if (alive && seen && pc.connectionState !== "connected") setFailed(true); }, 25000);
    return () => {
      alive = false; clearTimeout(failT);
      void c.untrack().finally(() => supabase.removeChannel(c));
      pc.close(); senderRef.current = null; audioSender.current = null; setRemoteAudio(null); sigRef.current = null; chRef.current = null;
    };
    }
  }, [room, me, other, host]);
  // Camera on/off: swap the outgoing track without renegotiating, and tell the other side
  useEffect(() => {
    const t = local?.getVideoTracks()[0] ?? null;
    void senderRef.current?.replaceTrack(t).catch(() => {});
    sigRef.current?.({ cam: !!t });
  }, [local]);
  useEffect(() => { const t = mic?.getAudioTracks()[0] ?? null; void audioSender.current?.replaceTrack(t).catch(() => {}); }, [mic]);
  const sendBeat = useCallback((b: BeatState) => { beatRef.current = b; void chRef.current?.send({ type: "broadcast", event: "beat", payload: b }); }, []);
  const sendCtl = useCallback((p: Omit<Ctl, "from">) => { void chRef.current?.send({ type: "broadcast", event: "ctl", payload: { ...p, from: me } }); }, [me]);
  const onCtl = useCallback((fn: (p: Ctl) => void) => { ctlFns.current.add(fn); return () => { ctlFns.current.delete(fn); }; }, []);
  return { sendCtl, onCtl, remote, remoteAudio, remoteCam, present, left, failed, connected: !!remote, beatIn, sendBeat };
}
