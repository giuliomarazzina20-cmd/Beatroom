import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useStore } from "./store";
import type { Invite } from "./realtime";

type Row = { id: string; room_id: string; beat_key: string; bars: number; turn_on: boolean; status: string; expires_at: string; sender_id: string };

/** Persistent invite → lobby Invite, or null when no longer active. */
export async function loadInvite(id: string, me: string): Promise<Invite | null> {
  const { data } = await supabase.from("beatroom_invites" as never).select("id,room_id,beat_key,bars,turn_on,status,expires_at,sender_id").eq("id", id).maybeSingle();
  const r = data as Row | null;
  if (!r || r.status !== "pending" || new Date(r.expires_at).getTime() < Date.now()) return null;
  const { data: p } = await supabase.from("profiles").select("username").eq("id", r.sender_id).maybeSingle();
  if (!p) return null;
  return { id: r.id, to: me, from: p.username, room: r.room_id, beat: r.beat_key, bars: (r.bars as 4 | 8 | 16) ?? 8, turnOn: r.turn_on };
}

/** Mark accepted/declined. Returns the resulting status ("accepted", "declined", "expired"…). */
export async function respondInvite(iv: Invite, uid: string, status: "accepted" | "declined"): Promise<string> {
  let id = iv.id;
  if (!id) {
    const { data } = await supabase.from("beatroom_invites" as never).select("id").eq("room_id", iv.room).eq("recipient_id", uid).eq("status", "pending").maybeSingle();
    id = (data as { id: string } | null)?.id;
    if (!id) return status; // live-only invite (no saved row): allow
  }
  const { data } = await supabase.rpc("respond_invite" as never, { _id: id, _status: status } as never);
  return (data as string | null) ?? status;
}

/** Opened from a push or the notification list. */
export function InviteScreen({ id }: { id: string }) {
  const s = useStore();
  const [dead, setDead] = useState(false);
  useEffect(() => {
    void loadInvite(id, s.me.username).then((iv) => { if (iv) { s.lobby.show(iv); s.pop(); } else setDead(true); });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex min-h-full flex-col items-center justify-center p-8 text-center">
      {dead ? (<>
        <p className="font-display text-2xl font-bold">Invite expired</p>
        <p className="mt-2 text-sm text-muted-foreground">This Beat Room invitation is no longer active.</p>
        <button data-swipe-back onClick={() => s.pop()} className="press mt-6 rounded-full bg-surface-2 px-6 py-3 font-semibold">Back</button>
      </>) : <p className="text-sm text-muted-foreground">Opening invite…</p>}
    </div>
  );
}
