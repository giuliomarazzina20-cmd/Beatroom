import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { BeatState } from "./realtime";

import { ICE } from "./realtime";
export const MAX_VIEWERS = 10;
const HEARTBEAT_MS = 15000;
export const LIVE_STALE_MS = 45000;

type Sig = { from: string; to: string; sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit };
export type LiveRow = { room_id: string; host_id: string; title: string; participants: string[]; beat_key: string; visibility: string; viewer_count: number; started_at: string; heartbeat_at: string };

/** Public lives that are still alive (host heartbeat within the last 45s). */
export async function loadLives(): Promise<LiveRow[]> {
  const since = new Date(Date.now() - LIVE_STALE_MS).toISOString();
  const { data } = await supabase.from("live_sessions").select("*").eq("visibility", "public").gt("heartbeat_at", since).order("started_at", { ascending: false }).limit(50);
  return (data ?? []) as LiveRow[];
}

/** Private lives I may rejoin: the database only returns rooms I was invited to (and haven't been revoked from). */
export async function loadMyPrivateLives(uid: string): Promise<(LiveRow & { host_username: string })[]> {
  const since = new Date(Date.now() - LIVE_STALE_MS).toISOString();
  const { data } = await supabase.from("live_sessions").select("*").eq("visibility", "private").neq("host_id", uid).gt("heartbeat_at", since).order("started_at", { ascending: false }).limit(20);
  const rows = (data ?? []) as LiveRow[];
  if (!rows.length) return [];
  const { data: ps } = await supabase.from("profiles").select("id,username").in("id", rows.map((r) => r.host_id));
  return rows.flatMap((r) => { const u = ps?.find((p) => p.id === r.host_id)?.username; return u ? [{ ...r, host_username: u }] : []; });
}

const TIME_HEARTBEAT_MS = 15000;
/**
 * Participant heartbeat for verified freestyle time. The backend credits at most 45s per
 * call, only while the session is active and another participant is present; reconnects,
 * second devices and retries never double-count. Recording/saving is irrelevant here.
 */
export function useFreestyleTime(room: string | undefined, on: boolean) {
  useEffect(() => {
    if (!room || !on) return;
    const beat = () => void supabase.rpc("session_heartbeat", { _room: room }).then(({ error }) => { if (error) console.warn("[time]", error.message); });
    beat();
    const i = window.setInterval(beat, TIME_HEARTBEAT_MS);
    window.addEventListener("pagehide", beat);
    return () => { clearInterval(i); window.removeEventListener("pagehide", beat); };
  }, [room, on]);
}

/** Host only: keeps the session row alive while the call is open, removes it on leave. */
export function useLiveRow(room: string | undefined, host: boolean, uid: string | null, d: { title: string; participants: string[]; participantIds: string[]; beat: string; vis: "public" | "private"; viewers: number }) {
  const dRef = useRef(d); dRef.current = d;
  useEffect(() => {
    if (!room || !host || !uid) return;
    const row = () => ({ room_id: room, host_id: uid, title: dRef.current.title, participants: dRef.current.participants, participant_ids: dRef.current.participantIds, beat_key: dRef.current.beat, visibility: dRef.current.vis, viewer_count: dRef.current.viewers, heartbeat_at: new Date().toISOString() });
    void supabase.from("live_sessions").upsert(row()).then(({ error }) => { if (error) console.error("[live] start", error); });
    const i = window.setInterval(() => { void supabase.from("live_sessions").upsert(row()); }, HEARTBEAT_MS);
    const end = () => { void supabase.from("live_sessions").delete().eq("room_id", room); };
    window.addEventListener("pagehide", end);
    return () => { clearInterval(i); window.removeEventListener("pagehide", end); end(); };
  }, [room, host, uid]);
  // Push beat / viewer changes right away
  useEffect(() => {
    if (!room || !host || !uid) return;
    void supabase.from("live_sessions").update({ beat_key: d.beat, viewer_count: d.viewers, participants: d.participants }).eq("room_id", room);
  }, [d.beat, d.viewers, d.participants.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Guest: is this room public? (the host decides; read from the live row) */
export function useRoomVisibility(room: string | undefined, known?: "public" | "private") {
  const [vis, setVis] = useState<"public" | "private" | undefined>(known);
  useEffect(() => {
    if (!room || known) return;
    let alive = true, n = 0;
    const look = async () => {
      const { data } = await supabase.from("live_sessions").select("visibility").eq("room_id", room).maybeSingle();
      if (!alive) return;
      if (data) setVis(data.visibility as "public" | "private");
      else if (++n < 10) window.setTimeout(look, 2000);
    };
    void look();
    return () => { alive = false; };
  }, [room, known]);
  return vis;
}

/**
 * Performer side of a public live: one send-only connection per viewer, on a separate
 * channel so viewers can never affect the performers' call. Viewers never send media.
 */
export function useLiveBroadcast(room: string | undefined, me: string, on: boolean, cam: MediaStream | null, mic: MediaStream | null, beat: BeatState) {
  const [viewers, setViewers] = useState(0);
  const tracks = useRef({ cam, mic }); tracks.current = { cam, mic };
  const beatRef = useRef(beat); beatRef.current = beat;
  const pcs = useRef(new Map<string, { pc: RTCPeerConnection; v: RTCRtpSender; a: RTCRtpSender }>());
  const chRef = useRef<RealtimeChannel | null>(null);
  useEffect(() => {
    if (!room || !on) return;
    const c = supabase.channel(`br-live-${room}`, { config: { presence: { key: me }, broadcast: { self: false } } });
    chRef.current = c;
    const sig = (to: string, s: Omit<Sig, "from" | "to">) => void c.send({ type: "broadcast", event: "sig", payload: { from: me, to, ...s } });
    const connect = async (v: string) => {
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const vt = pc.addTransceiver("video", { direction: "sendonly" });
      const at = pc.addTransceiver("audio", { direction: "sendonly" });
      const cv = tracks.current.cam?.getVideoTracks()[0]; if (cv) void vt.sender.replaceTrack(cv);
      const ma = tracks.current.mic?.getAudioTracks()[0]; if (ma) void at.sender.replaceTrack(ma);
      pcs.current.set(v, { pc, v: vt.sender, a: at.sender });
      pc.onicecandidate = (e) => { if (e.candidate) sig(v, { ice: e.candidate.toJSON() }); };
      try { const o = await pc.createOffer(); await pc.setLocalDescription(o); sig(v, { sdp: o }); } catch (e) { console.warn("[live] offer", e); }
    };
    c.on("presence", { event: "sync" }, () => {
      const st = c.presenceState() as Record<string, { role?: string }[]>;
      const vs = Object.entries(st).filter(([, m]) => m[0]?.role === "v").map(([k]) => k).slice(0, MAX_VIEWERS);
      setViewers(vs.length);
      for (const v of vs) if (!pcs.current.has(v)) { void connect(v); void c.send({ type: "broadcast", event: "beat", payload: beatRef.current }); }
      for (const [k, x] of pcs.current) if (!vs.includes(k)) { x.pc.close(); pcs.current.delete(k); }
    }).on("broadcast", { event: "sig" }, async ({ payload }) => {
      const p = payload as Sig; if (p.to !== me) return;
      const x = pcs.current.get(p.from); if (!x) return;
      try { if (p.sdp) await x.pc.setRemoteDescription(p.sdp); else if (p.ice) await x.pc.addIceCandidate(p.ice); } catch (e) { console.warn("[live] sig", e); }
    }).subscribe((s) => { if (s === "SUBSCRIBED") void c.track({ role: "p" }); });
    return () => { for (const x of pcs.current.values()) x.pc.close(); pcs.current.clear(); chRef.current = null; setViewers(0); void supabase.removeChannel(c); };
  }, [room, me, on]);
  useEffect(() => { const t = cam?.getVideoTracks()[0] ?? null; for (const x of pcs.current.values()) void x.v.replaceTrack(t).catch(() => {}); }, [cam]);
  useEffect(() => { const t = mic?.getAudioTracks()[0] ?? null; for (const x of pcs.current.values()) void x.a.replaceTrack(t).catch(() => {}); }, [mic]);
  useEffect(() => { void chRef.current?.send({ type: "broadcast", event: "beat", payload: beat }); }, [beat.beat, beat.playing, beat.rev]); // eslint-disable-line react-hooks/exhaustive-deps
  return viewers;
}

/** Viewer side: receive-only streams from every performer + the shared beat state. */
export function useLiveWatch(room: string, me: string) {
  const [streams, setStreams] = useState<Record<string, { video?: MediaStream; audio?: MediaStream }>>({});
  const [performers, setPerformers] = useState<string[]>([]);
  const [viewers, setViewers] = useState(0);
  const [beat, setBeat] = useState<BeatState | null>(null);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    const key = `v:${me}:${Math.random().toString(36).slice(2, 6)}`;
    const c = supabase.channel(`br-live-${room}`, { config: { presence: { key }, broadcast: { self: false } } });
    const pcs = new Map<string, RTCPeerConnection>();
    let seen = false;
    c.on("presence", { event: "sync" }, () => {
      const st = c.presenceState() as Record<string, { role?: string }[]>;
      const ps = Object.entries(st).filter(([, m]) => m[0]?.role === "p").map(([k]) => k);
      setPerformers(ps); setViewers(Object.values(st).filter((m) => m[0]?.role === "v").length);
      if (ps.length) seen = true; else if (seen) setEnded(true);
      for (const [k, pc] of pcs) if (!ps.includes(k)) { pc.close(); pcs.delete(k); setStreams((s) => { const n = { ...s }; delete n[k]; return n; }); }
    }).on("broadcast", { event: "beat" }, ({ payload }) => {
      const b = payload as BeatState; setBeat((x) => (!x || b.rev >= x.rev ? b : x));
    }).on("broadcast", { event: "sig" }, async ({ payload }) => {
      const p = payload as Sig; if (p.to !== key) return;
      try {
        if (p.sdp?.type === "offer") {
          pcs.get(p.from)?.close();
          const pc = new RTCPeerConnection({ iceServers: ICE }); pcs.set(p.from, pc);
          pc.onicecandidate = (e) => { if (e.candidate) void c.send({ type: "broadcast", event: "sig", payload: { from: key, to: p.from, ice: e.candidate.toJSON() } }); };
          pc.ontrack = (e) => setStreams((s) => ({ ...s, [p.from]: { ...s[p.from], [e.track.kind === "audio" ? "audio" : "video"]: new MediaStream([e.track]) } }));
          await pc.setRemoteDescription(p.sdp);
          const a = await pc.createAnswer(); await pc.setLocalDescription(a);
          void c.send({ type: "broadcast", event: "sig", payload: { from: key, to: p.from, sdp: a } });
        } else if (p.ice) await pcs.get(p.from)?.addIceCandidate(p.ice);
      } catch (e) { console.warn("[watch] sig", e); }
    }).subscribe((s) => { if (s === "SUBSCRIBED") void c.track({ role: "v" }); });
    return () => { for (const pc of pcs.values()) pc.close(); void supabase.removeChannel(c); };
  }, [room, me]);
  return { streams, performers, viewers, beat, ended };
}
