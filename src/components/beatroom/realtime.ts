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
    void loadIce();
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
export type BeatState = { beat: string; playing: boolean; host: string; rev: number; seek?: { t: number; at: number }; queue?: string[]; shuffle?: boolean };

/** Room control messages (recording consent / indicator). */
export type Ctl = { from: string; t: "rec-ask" | "rec-ok" | "rec-no" | "rec-on" | "rec-off" | "turn" | "leave" | "beat-req" | "beat-no"; name?: string; to?: string };

type Signal = { from: string; to: string; sid?: string; sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit; cam?: boolean; mic?: boolean; hello?: boolean };

export type PeerState = "connecting" | "connected" | "reconnecting" | "failed";
export type Peer = { video: MediaStream | null; audio: MediaStream | null; cam: boolean; mic?: boolean; failed: boolean; state: PeerState };
const MAX_PEERS = 2; // rooms hold up to 3 people (me + 2), direct mesh connections

/** Voice: Opus at a generous bitrate, high network priority (music app, keep the voice clean). */
async function tuneAudio(sender: RTCRtpSender | null) {
  if (!sender) return;
  try {
    const p = sender.getParameters();
    if (!p.encodings?.length) p.encodings = [{}];
    p.encodings[0]!.maxBitrate = 96000;
    (p.encodings[0] as RTCRtpEncodingParameters & { networkPriority?: string; priority?: string }).networkPriority = "high";
    (p.encodings[0] as RTCRtpEncodingParameters & { priority?: string }).priority = "high";
    await sender.setParameters(p);
  } catch { /* not supported on this browser */ }
}

type Conn = { pc: RTCPeerConnection; v: RTCRtpSender | null; a: RTCRtpSender | null; sid: string; offerer: boolean; born: number; badSince: number };

/**
 * Room presence + mesh calls (up to 3 people). One RTCPeerConnection per other participant;
 * the user with the lower username makes the offer, the other asks for one ("hello") whenever it
 * has no connection. Every connection has a session id (sid): a new sid = brand-new connection,
 * same sid = ICE restart on the existing one. A watchdog rebuilds connections that never connect
 * or stay broken, and coming back to the app re-checks everything.
 * Camera/mic tracks are swapped with replaceTrack, never renegotiated.
 */
export function useRoom(room: string | undefined, me: string, _other: string | undefined, _host: boolean, local: MediaStream | null, mic: MediaStream | null = null, muted = false) {
  const [peers, setPeers] = useState<Record<string, Peer>>({});
  const [present, setPresent] = useState<Set<string>>(new Set());
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [beatIn, setBeatIn] = useState<BeatState | null>(null);
  const beatRef = useRef<BeatState | null>(null);
  const chRef = useRef<RealtimeChannel | null>(null);
  const ctlFns = useRef(new Set<(p: Ctl) => void>());
  const localRef = useRef(local); localRef.current = local;
  const micRef = useRef(mic); micRef.current = mic;
  const mutedRef = useRef(muted); mutedRef.current = muted;
  const microphoneOn = () => !mutedRef.current && !!micRef.current?.getAudioTracks().some((t) => t.enabled && t.readyState === "live");
  const pcs = useRef(new Map<string, Conn>());
  const sigRef = useRef<((to: string, s: Omit<Signal, "from" | "to">) => void) | null>(null);
  useEffect(() => {
    if (!room) return;
    let cleanup = () => {};
    let dead = false;
    const t = window.setTimeout(() => { void loadIce().finally(() => { if (!dead) cleanup = start(); }); }, 0);
    return () => { dead = true; clearTimeout(t); cleanup(); };
    function start() {
    let alive = true;
    const inst = Math.random().toString(36).slice(2);
    const pending = new Map<string, RTCIceCandidateInit[]>();
    const insts = new Map<string, string>(); // peer -> their presence instance (changes when they rejoin)
    const c = supabase.channel(`br-room-${room}`, { config: { presence: { key: me }, broadcast: { self: false } } });
    chRef.current = c;
    const sig = (to: string, s: Omit<Signal, "from" | "to">) => void c.send({ type: "broadcast", event: "signal", payload: { from: me, to, ...s } });
    sigRef.current = sig;
    const patch = (n: string, p: Partial<Peer>) => { if (alive) setPeers((x) => ({ ...x, [n]: { video: null, audio: null, cam: false, failed: false, state: "connecting", ...x[n], ...p } })); };
    const drop = (n: string) => { const e = pcs.current.get(n); if (e) { e.pc.close(); pcs.current.delete(n); } pending.delete(n); setPeers((x) => { const y = { ...x }; delete y[n]; return y; }); };
    const attach = async (e: Conn) => {
      const lv = localRef.current?.getVideoTracks()[0] ?? null; if (e.v) await e.v.replaceTrack(lv).catch(() => {});
      const la = micRef.current?.getAudioTracks()[0] ?? null; if (e.a) { await e.a.replaceTrack(la).catch(() => {}); void tuneAudio(e.a); }
    };
    const make = (n: string, offerer: boolean, sid: string) => {
      const old = pcs.current.get(n); if (old) { old.pc.close(); pcs.current.delete(n); }
      const pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: "max-bundle" });
      const e: Conn = { pc, v: null, a: null, sid, offerer, born: Date.now(), badSince: 0 };
      pcs.current.set(n, e);
      if (offerer) {
        // audio first: it matters most for a freestyle
        e.a = pc.addTransceiver("audio", { direction: "sendrecv" }).sender;
        e.v = pc.addTransceiver("video", { direction: "sendrecv" }).sender;
        void attach(e);
      }
      pc.onicecandidate = (ev) => { if (ev.candidate) sig(n, { sid, ice: ev.candidate.toJSON() }); };
      pc.ontrack = (ev) => {
        if (pcs.current.get(n)?.pc !== pc) return;
        const s = new MediaStream([ev.track]);
        if (ev.track.kind === "audio") patch(n, { audio: s }); else patch(n, { video: s });
      };
      pc.onconnectionstatechange = () => {
        if (pcs.current.get(n)?.pc !== pc) return;
        const st = pc.connectionState;
        console.info(`[room] ${n}: ${st}`);
        if (st === "connected") { e.badSince = 0; patch(n, { failed: false, state: "connected" }); void tuneAudio(e.a); }
        else if (st === "disconnected" || st === "failed") {
          if (!e.badSince) e.badSince = Date.now();
          patch(n, { state: "reconnecting" });
          if (st === "failed") restart(n);
        }
      };
      patch(n, { state: "connecting", failed: false });
      return e;
    };
    /** Offerer: same pc, ICE restart (keeps DTLS) — the answerer recognises the sid and reuses its pc. */
    const restart = (n: string) => {
      const e = pcs.current.get(n); if (!e) return;
      if (!e.offerer) { sig(n, { hello: true }); return; }
      void (async () => { try { const o = await e.pc.createOffer({ iceRestart: true }); await e.pc.setLocalDescription(o); sig(n, { sid: e.sid, sdp: o }); } catch (err) { console.warn("[room] restart", err); } })();
    };
    /** Offerer: brand-new connection. */
    const offer = (n: string) => {
      const e = make(n, true, Math.random().toString(36).slice(2));
      void (async () => { try { const o = await e.pc.createOffer(); await e.pc.setLocalDescription(o); sig(n, { sid: e.sid, sdp: o, cam: !!localRef.current, mic: microphoneOn() }); } catch (err) { console.warn("[room] offer", err); patch(n, { failed: true, state: "failed" }); } })();
    };
    const connectTo = (n: string) => { if (me < n) offer(n); else sig(n, { hello: true, cam: !!localRef.current, mic: microphoneOn() }); };
    // Watchdog: rebuild connections that never connected or stay broken; mark them failed after a while
    const firstBad = new Map<string, number>();
    const dog = window.setInterval(() => {
      const now = Date.now();
      pcs.current.forEach((e, n) => {
        if (e.pc.connectionState === "connected") { firstBad.delete(n); return; }
        if (!firstBad.has(n)) firstBad.set(n, now);
        if (now - firstBad.get(n)! > 30000) patch(n, { failed: true, state: "failed" });
        if (now - (e.badSince || e.born) > 12000) { e.badSince = now; if (e.offerer) offer(n); else sig(n, { hello: true }); }
      });
    }, 4000);
    c.on("presence", { event: "sync" }, () => {
      const state = c.presenceState() as Record<string, { inst?: string }[]>;
      const keys = new Set(Object.keys(state));
      setPresent(keys);
      const others = [...keys].filter((k) => k !== me).sort().slice(0, MAX_PEERS);
      for (const n of others) {
        const their = state[n]?.[state[n]!.length - 1]?.inst ?? "";
        const rejoined = insts.get(n) !== their;
        insts.set(n, their);
        if (rejoined || !pcs.current.has(n)) {
          setGone((g) => { if (!g.has(n)) return g; const y = new Set(g); y.delete(n); return y; });
          if (beatRef.current) void c.send({ type: "broadcast", event: "beat", payload: beatRef.current });
          connectTo(n);
        }
      }
      for (const n of [...pcs.current.keys()]) if (!keys.has(n)) { drop(n); insts.delete(n); setGone((g) => new Set(g).add(n)); }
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
        if (typeof p.mic === "boolean") patch(n, { mic: p.mic });
        if (p.hello) {
          // the other side has no working connection: the offerer starts a fresh one
          if (me < n) offer(n);
          return;
        }
        if (p.sdp) {
          let e = pcs.current.get(n);
          if (p.sdp.type === "offer") {
            if (!e || e.sid !== p.sid) { pending.delete(n); e = make(n, false, p.sid ?? ""); }
            const pc = e.pc;
            await pc.setRemoteDescription(p.sdp);
            for (const rt of pc.getTransceivers()) {
              if (rt.mid == null) continue;
              rt.direction = "sendrecv";
              const kind = rt.receiver.track?.kind;
              if (kind === "video") e.v = rt.sender; else if (kind === "audio") e.a = rt.sender;
            }
            await attach(e);
            const q = pending.get(n) ?? []; pending.delete(n); for (const c0 of q) await pc.addIceCandidate(c0).catch(() => {});
            const a = await pc.createAnswer(); await pc.setLocalDescription(a); sig(n, { sid: e.sid, sdp: a, mic: microphoneOn() });
          } else {
            if (!e || e.sid !== p.sid || e.pc.signalingState !== "have-local-offer") return;
            await e.pc.setRemoteDescription(p.sdp);
            const q = pending.get(n) ?? []; pending.delete(n); for (const c0 of q) await e.pc.addIceCandidate(c0).catch(() => {});
          }
        } else if (p.ice) {
          const e = pcs.current.get(n);
          if (e && e.sid === p.sid && e.pc.remoteDescription) await e.pc.addIceCandidate(p.ice).catch(() => {});
          else if (!e || e.sid !== p.sid || !e.pc.remoteDescription) pending.set(n, [...(pending.get(n) ?? []), p.ice]);
        }
      } catch (err) { console.warn("[room] signal", err); }
    }).subscribe((st) => { if (st === "SUBSCRIBED") void c.track({ at: Date.now(), inst }); });
    // Back online / back to the app: re-announce presence and repair broken connections
    const repair = () => {
      if (document.visibilityState === "hidden") return;
      void c.track({ at: Date.now(), inst });
      pcs.current.forEach((e, n) => { const st = e.pc.connectionState; if (st === "failed" || st === "disconnected") restart(n); });
    };
    window.addEventListener("online", repair);
    document.addEventListener("visibilitychange", repair);
    return () => {
      alive = false; clearInterval(dog);
      window.removeEventListener("online", repair); document.removeEventListener("visibilitychange", repair);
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
  useEffect(() => { const t = mic?.getAudioTracks()[0] ?? null; pcs.current.forEach((e) => { void e.a?.replaceTrack(t).catch(() => {}); void tuneAudio(e.a); }); }, [mic]);
  // Informational state only: preserve existing tracks, mute handling and audio routing.
  useEffect(() => {
    const publish = () => pcs.current.forEach((_, n) => sigRef.current?.(n, { mic: microphoneOn() }));
    const tracks = mic?.getAudioTracks() ?? [];
    publish();
    tracks.forEach((t) => t.addEventListener("ended", publish));
    return () => tracks.forEach((t) => t.removeEventListener("ended", publish));
  }, [mic, muted]);
  const sendBeat = useCallback((b: BeatState) => { beatRef.current = b; void chRef.current?.send({ type: "broadcast", event: "beat", payload: b }); }, []);
  const sendCtl = useCallback((p: Omit<Ctl, "from">) => { void chRef.current?.send({ type: "broadcast", event: "ctl", payload: { ...p, from: me } }); }, [me]);
  const onCtl = useCallback((fn: (p: Ctl) => void) => { ctlFns.current.add(fn); return () => { ctlFns.current.delete(fn); }; }, []);
  const names = Object.keys(peers).sort();
  const first = _other && peers[_other] ? _other : names[0];
  const p0 = first ? peers[first] : undefined;
  const remoteAudios = names.map((n) => peers[n]!.audio).filter((x): x is MediaStream => !!x);
  return { sendCtl, onCtl, peers, gone, remote: p0?.video ?? null, remoteAudio: p0?.audio ?? null, remoteAudios, remoteCam: p0?.cam ?? false, present, left: !!_other && gone.has(_other), failed: !!p0?.failed, connected: p0?.state === "connected", beatIn, sendBeat };
}
