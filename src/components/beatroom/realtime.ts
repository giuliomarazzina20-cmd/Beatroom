import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/** Room invite sent between real accounts over the lobby channel. */
export type Invite = { to: string; from: string; room: string; beat: string; bars: 4 | 8 | 16; turnOn: boolean };
export type Reply = { to: string; from: string; room: string; ok: boolean };
export type Lobby = {
  online: Set<string>;
  incoming: Invite | null;
  clearIncoming: () => void;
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
    sendInvite: useCallback((i: Invite) => send("invite", i), [send]),
    cancelInvite: useCallback((to: string, room: string) => send("cancel", { to, room }), [send]),
    reply: useCallback((r: Reply) => send("reply", r), [send]),
    onReply: useCallback((fn: (r: Reply) => void) => { replyFns.current.add(fn); return () => { replyFns.current.delete(fn); }; }, []),
  };
}

type Signal = { from: string; to: string; sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit };

/**
 * Room presence + 1-to-1 video (no audio yet). The host creates the offer when
 * the other person shows up in the room; signaling goes over a broadcast channel.
 */
export function useRoom(room: string | undefined, me: string, other: string | undefined, host: boolean) {
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [present, setPresent] = useState<Set<string>>(new Set());
  const [left, setLeft] = useState(false);
  const [camError, setCamError] = useState(false);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  useEffect(() => {
    if (!room || !other) return;
    let cleanup = () => {};
    const t = window.setTimeout(() => { cleanup = start(); }, 0);
    return () => { clearTimeout(t); cleanup(); };
    function start() {
    let alive = true, seen = false, offered = false;
    let stream: MediaStream | null = null;
    const pending: RTCIceCandidateInit[] = [];
    const pc = new RTCPeerConnection({ iceServers: ICE });
    pcRef.current = pc;
    const dbg = (k: string) => { const w = window as unknown as { __br?: Record<string, unknown> }; w.__br = { ...(w.__br ?? {}), [k]: ((w.__br?.[k] as number) ?? 0) + 1, pc: pc.connectionState, ice: pc.iceConnectionState, gat: pc.iceGatheringState }; };
    pc.onconnectionstatechange = () => dbg('st'); pc.onicegatheringstatechange = () => dbg('gath');
    const c = supabase.channel(`br-room-${room}`, { config: { presence: { key: me }, broadcast: { self: false } } });
    const other2 = other!;
    const sig = (s: Omit<Signal, "from" | "to">) => void c.send({ type: "broadcast", event: "signal", payload: { from: me, to: other, ...s } });
    pc.onicecandidate = (e) => { dbg('candOut'); if (e.candidate) sig({ ice: e.candidate.toJSON() }); };
    pc.ontrack = (e) => { if (alive) setRemote(e.streams[0] ?? new MediaStream([e.track])); };
    const ready = (async () => {
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false }); }
      catch { if (alive) setCamError(true); }
      if (!alive) { stream?.getTracks().forEach((t) => t.stop()); return; }
      if (stream) { setLocal(stream); stream.getTracks().forEach((t) => pc.addTrack(t, stream!)); }
      else pc.addTransceiver("video", { direction: "recvonly" });
    })();
    const offer = async () => {
      if (offered) return; offered = true;
      await ready;
      const o = await pc.createOffer(); await pc.setLocalDescription(o); sig({ sdp: o });
    };
    c.on("presence", { event: "sync" }, () => {
      const keys = new Set(Object.keys(c.presenceState()));
      setPresent(keys);
      if (keys.has(other2)) { seen = true; setLeft(false); if (host) void offer(); }
      else if (seen) { setLeft(true); setRemote(null); }
    }).on("broadcast", { event: "signal" }, async ({ payload }) => {
      const p = payload as Signal; dbg(p.sdp ? 'sdpIn' : 'iceIn');
      if (p.to !== me || p.from !== other) return;
      try {
        if (p.sdp) {
          await ready;
          await pc.setRemoteDescription(p.sdp);
          while (pending.length) await pc.addIceCandidate(pending.shift()!);
          if (p.sdp.type === "offer") { const a = await pc.createAnswer(); await pc.setLocalDescription(a); sig({ sdp: a }); }
        } else if (p.ice) {
          if (pc.remoteDescription) await pc.addIceCandidate(p.ice); else pending.push(p.ice);
        }
      } catch (e) { console.warn("[room] signal", e); }
    }).subscribe((st) => { if (st === "SUBSCRIBED") void c.track({ at: Date.now() }); });
    return () => {
      alive = false;
      void c.untrack().finally(() => supabase.removeChannel(c));
      pc.close(); pcRef.current = null;
      stream?.getTracks().forEach((t) => t.stop());
    };
    }
  }, [room, me, other, host]);
  const setVideoOn = useCallback((on: boolean) => { local?.getVideoTracks().forEach((t) => (t.enabled = on)); }, [local]);
  return { local, remote, present, left, camError, setVideoOn, connected: !!remote };
}
