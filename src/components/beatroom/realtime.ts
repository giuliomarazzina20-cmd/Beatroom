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
  /** In-app only: tells everyone with the app open that a public session started. */
  sendLive: (room: string) => void;
  onLive: (fn: (l: { from: string; room: string }) => void) => () => void;
};

/**
 * ICE servers. Starts with STUN; loadIce() swaps in short-lived TURN relay credentials from the
 * server (mutated in place so every importer sees them). TURN is what makes calls work across
 * different Wi-Fi / 4G / 5G networks where a direct path is blocked.
 */
export const ICE: RTCIceServer[] = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
let icePromise: Promise<void> | null = null;
let iceAt = 0;
export function loadIce(): Promise<void> {
  if (icePromise && Date.now() - iceAt < 6 * 3600_000) return icePromise;
  iceAt = Date.now();
  icePromise = (async () => {
    try {
      const { getIceServers } = await import("@/lib/turn.functions");
      const r = await Promise.race([getIceServers(), new Promise<null>((res) => setTimeout(() => res(null), 4000))]);
      if (r?.servers?.length) { ICE.splice(0, ICE.length, ...(r.servers as RTCIceServer[])); if (!r.turn) console.warn("[ice] no TURN relay configured: calls across strict networks may fail"); }
    } catch (e) { console.warn("[ice] load failed", e); icePromise = null; }
  })();
  return icePromise;
}

/** Global presence (who is online) + invites. One channel per signed-in user. */
export function useLobby(username: string | undefined): Lobby {
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [incoming, setIncoming] = useState<Invite | null>(null);
  const ch = useRef<RealtimeChannel | null>(null);
  const replyFns = useRef(new Set<(r: Reply) => void>());
  const liveFns = useRef(new Set<(l: { from: string; room: string }) => void>());
  useEffect(() => {
    if (!username) return;
    let c: RealtimeChannel | null = null;
    // Deferred so a quick mount/unmount (dev double-run) never reuses a closing channel
    const t = window.setTimeout(() => { c = supabase.channel("br-lobby", { config: { presence: { key: username } } });
    const cc = c;
    cc.on("presence", { event: "sync" }, () => setOnline(new Set(Object.keys(cc.presenceState()))))
      .on("broadcast", { event: "invite" }, ({ payload }) => { const p = payload as Invite; if (p.to === username) setIncoming(p); })
      .on("broadcast", { event: "cancel" }, ({ payload }) => { const p = payload as { to: string; room: string }; if (p.to === username) setIncoming((x) => (x?.room === p.room ? null : x)); })
      .on("broadcast", { event: "live" }, ({ payload }) => { const p = payload as { from: string; room: string }; if (p.from !== username) liveFns.current.forEach((f) => f(p)); })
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
    sendLive: useCallback((room: string) => send("live", { from: username, room }), [send, username]),
    onLive: useCallback((fn: (l: { from: string; room: string }) => void) => { liveFns.current.add(fn); return () => { liveFns.current.delete(fn); }; }, []),
  };
}

/** Shared room beat state: who controls the beat, which beat, playing or paused. rev = last-writer-wins. */
export type BeatState = { beat: string; playing: boolean; host: string; rev: number };

/** Room control messages (recording consent / indicator). */
export type Ctl = { from: string; t: "rec-ask" | "rec-ok" | "rec-no" | "rec-on" | "rec-off" | "turn"; name?: string };

type Signal = { from: string; to: string; sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit; cam?: boolean };

export type Peer = { video: MediaStream | null; audio: MediaStream | null; cam: boolean; failed: boolean };
const MAX_PEERS = 2; // rooms hold up to 3 people (me + 2), direct mesh connections

/**
 * Room presence + mesh calls (up to 3 people). One RTCPeerConnection per other participant;
 * the user with the lower username makes the offer. Peers are discovered from room presence,
 * so a third Buddy can join later, leaving drops only that peer, and reconnecting rejoins.
 * Camera/mic tracks are swapped with replaceTrack, never renegotiated.
 */
export function useRoom(room: string | undefined, me: string, _other: string | undefined, _host: boolean, local: MediaStream | null, mic: MediaStream | null = null) {
  const [peers, setPeers] = useState<Record<string, Peer>>({});
  const [present, setPresent] = useState<Set<string>>(new Set());
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [beatIn, setBeatIn] = useState<BeatState | null>(null);
  const beatRef = useRef<BeatState | null>(null);
  const chRef = useRef<RealtimeChannel | null>(null);
  const ctlFns = useRef(new Set<(p: Ctl) => void>());
  const localRef = useRef(local); localRef.current = local;
  const micRef = useRef(mic); micRef.current = mic;
  const pcs = useRef(new Map<string, { pc: RTCPeerConnection; v: RTCRtpSender | null; a: RTCRtpSender | null }>());
  const sigRef = useRef<((to: string, s: Omit<Signal, "from" | "to">) => void) | null>(null);
  useEffect(() => {
    if (!room) return;
    let cleanup = () => {};
    const t = window.setTimeout(() => { cleanup = start(); }, 0);
    return () => { clearTimeout(t); cleanup(); };
    function start() {
    let alive = true;
    const pending = new Map<string, RTCIceCandidateInit[]>();
    const seen = new Set<string>();
    const c = supabase.channel(`br-room-${room}`, { config: { presence: { key: me }, broadcast: { self: false } } });
    chRef.current = c;
    const sig = (to: string, s: Omit<Signal, "from" | "to">) => void c.send({ type: "broadcast", event: "signal", payload: { from: me, to, ...s } });
    sigRef.current = sig;
    const patch = (n: string, p: Partial<Peer>) => { if (alive) setPeers((x) => ({ ...x, [n]: { video: null, audio: null, cam: true, failed: false, ...x[n], ...p } })); };
    const drop = (n: string) => { const e = pcs.current.get(n); if (e) { e.pc.close(); pcs.current.delete(n); } pending.delete(n); setPeers((x) => { const y = { ...x }; delete y[n]; return y; }); };
    const make = (n: string, offerer: boolean) => {
      drop(n);
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const e = { pc, v: null as RTCRtpSender | null, a: null as RTCRtpSender | null };
      pcs.current.set(n, e);
      if (offerer) {
        const tv = pc.addTransceiver("video", { direction: "sendrecv" }); e.v = tv.sender;
        const lv = localRef.current?.getVideoTracks()[0]; if (lv) void tv.sender.replaceTrack(lv);
        const ta = pc.addTransceiver("audio", { direction: "sendrecv" }); e.a = ta.sender;
        const la = micRef.current?.getAudioTracks()[0]; if (la) void ta.sender.replaceTrack(la);
      }
      pc.onicecandidate = (ev) => { if (ev.candidate) sig(n, { ice: ev.candidate.toJSON() }); };
      pc.ontrack = (ev) => { if (pcs.current.get(n)?.pc !== pc) return; if (ev.track.kind === "audio") patch(n, { audio: new MediaStream([ev.track]) }); else patch(n, { video: new MediaStream([ev.track]), failed: false }); };
      pc.onconnectionstatechange = () => {
        if (pcs.current.get(n)?.pc !== pc) return;
        if (pc.connectionState === "connected") patch(n, { failed: false });
        if (pc.connectionState === "failed") {
          patch(n, { failed: true });
          // Network blip: the offerer restarts ICE once with a fresh offer
          if (offerer) void (async () => { try { pc.restartIce(); const o = await pc.createOffer({ iceRestart: true }); await pc.setLocalDescription(o); sig(n, { sdp: o }); } catch { /* stays failed */ } })();
        }
      };
      window.setTimeout(() => { if (alive && pcs.current.get(n)?.pc === pc && pc.connectionState !== "connected") patch(n, { failed: true }); }, 25000);
      patch(n, {});
      return e;
    };
    c.on("presence", { event: "sync" }, () => {
      const keys = new Set(Object.keys(c.presenceState()));
      setPresent(keys);
      // keep the first two other people (by join order is unknown, so alphabetical for determinism)
      const others = [...keys].filter((k) => k !== me).sort().slice(0, MAX_PEERS);
      for (const n of others) {
        if (!seen.has(n) || !pcs.current.has(n)) {
          seen.add(n);
          setGone((g) => { if (!g.has(n)) return g; const y = new Set(g); y.delete(n); return y; });
          sig(n, { cam: !!localRef.current });
          if (beatRef.current) void c.send({ type: "broadcast", event: "beat", payload: beatRef.current });
          if (me < n) { const e = make(n, true); void (async () => { try { const o = await e.pc.createOffer(); await e.pc.setLocalDescription(o); sig(n, { sdp: o }); } catch (err) { console.warn("[room] offer", err); patch(n, { failed: true }); } })(); }
        }
      }
      for (const n of [...pcs.current.keys()]) if (!keys.has(n)) { drop(n); setGone((g) => new Set(g).add(n)); }
    }).on("broadcast", { event: "beat" }, ({ payload }) => {
      const b = payload as BeatState;
      if (!beatRef.current || b.rev > beatRef.current.rev) { beatRef.current = b; setBeatIn(b); }
    }).on("broadcast", { event: "ctl" }, ({ payload }) => {
      const p = payload as Ctl; if (p.from !== me) ctlFns.current.forEach((f) => f(p));
    }).on("broadcast", { event: "signal" }, async ({ payload }) => {
      const p = payload as Signal;
      if (p.to !== me) return;
      const n = p.from;
      try {
        if (typeof p.cam === "boolean") patch(n, { cam: p.cam });
        if (p.sdp) {
          let e = pcs.current.get(n);
          if (p.sdp.type === "offer") e = make(n, false); // a new offer = the peer (re)joined
          if (!e) return;
          const pc = e.pc;
          await pc.setRemoteDescription(p.sdp);
          const q = pending.get(n) ?? []; while (q.length) await pc.addIceCandidate(q.shift()!);
          if (p.sdp.type === "offer") {
            for (const rt of pc.getTransceivers()) {
              const kind = rt.receiver.track?.kind; if (rt.mid == null && !rt.currentDirection) continue;
              rt.direction = "sendrecv";
              if (kind === "video") { e.v = rt.sender; const l = localRef.current?.getVideoTracks()[0]; if (l) await rt.sender.replaceTrack(l); }
              else if (kind === "audio") { e.a = rt.sender; const m = micRef.current?.getAudioTracks()[0]; if (m) await rt.sender.replaceTrack(m); }
            }
            const a = await pc.createAnswer(); await pc.setLocalDescription(a); sig(n, { sdp: a });
          }
        } else if (p.ice) {
          const pc = pcs.current.get(n)?.pc;
          if (pc?.remoteDescription) await pc.addIceCandidate(p.ice); else pending.set(n, [...(pending.get(n) ?? []), p.ice]);
        }
      } catch (err) { console.warn("[room] signal", err); }
    }).subscribe((st) => { if (st === "SUBSCRIBED") void c.track({ at: Date.now() }); });
    // Auto-rejoin: when the tab comes back online, re-announce presence so peers reconnect
    const onOnline = () => { void c.track({ at: Date.now() }); };
    window.addEventListener("online", onOnline);
    return () => {
      alive = false; window.removeEventListener("online", onOnline);
      void c.untrack().finally(() => supabase.removeChannel(c));
      pcs.current.forEach((e) => e.pc.close()); pcs.current.clear();
      setPeers({}); sigRef.current = null; chRef.current = null;
    };
    }
  }, [room, me]);
  // Camera/mic on/off: swap outgoing tracks on every connection and tell the others
  useEffect(() => {
    const t = local?.getVideoTracks()[0] ?? null;
    pcs.current.forEach((e, n) => { void e.v?.replaceTrack(t).catch(() => {}); sigRef.current?.(n, { cam: !!t }); });
  }, [local]);
  useEffect(() => { const t = mic?.getAudioTracks()[0] ?? null; pcs.current.forEach((e) => void e.a?.replaceTrack(t).catch(() => {})); }, [mic]);
  const sendBeat = useCallback((b: BeatState) => { beatRef.current = b; void chRef.current?.send({ type: "broadcast", event: "beat", payload: b }); }, []);
  const sendCtl = useCallback((p: Omit<Ctl, "from">) => { void chRef.current?.send({ type: "broadcast", event: "ctl", payload: { ...p, from: me } }); }, [me]);
  const onCtl = useCallback((fn: (p: Ctl) => void) => { ctlFns.current.add(fn); return () => { ctlFns.current.delete(fn); }; }, []);
  const names = Object.keys(peers).sort();
  const first = _other && peers[_other] ? _other : names[0];
  const p0 = first ? peers[first] : undefined;
  const remoteAudios = names.map((n) => peers[n]!.audio).filter((x): x is MediaStream => !!x);
  return { sendCtl, onCtl, peers, gone, remote: p0?.video ?? null, remoteAudio: p0?.audio ?? null, remoteAudios, remoteCam: p0?.cam ?? true, present, left: !!_other && gone.has(_other), failed: !!p0?.failed, connected: !!p0?.video, beatIn, sendBeat };
}
