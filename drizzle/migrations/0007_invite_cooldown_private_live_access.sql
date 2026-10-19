CREATE OR REPLACE FUNCTION public.send_invite(_to_username text, _room text, _beat text, _bars integer, _turn_on boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
declare rid uuid; rrole user_role; iid uuid; made timestamptz; u text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id, role into rid, rrole from profiles where username = _to_username;
  if rid is null or rid = auth.uid() then return null; end if;
  if rrole = 'producer' then return null; end if;
  update beatroom_invites set status = 'expired' where recipient_id = rid and status = 'pending' and expires_at < now();
  select id, created_at into iid, made from beatroom_invites where sender_id = auth.uid() and recipient_id = rid and room_id = _room and status = 'pending' order by created_at desc limit 1;
  select username into u from profiles where id = auth.uid();
  if iid is not null then
    -- one active invite per user/session; resend allowed only after 30s
    if made > now() - interval '30 seconds' then return iid; end if;
    update beatroom_invites set created_at = now(), expires_at = now() + interval '10 minutes', beat_key = _beat where id = iid;
    perform notify(rid, auth.uid(), 'beatroom_invite', iid::text, 'Freestyle invite', u || ' has invited you to freestyle.');
    return iid;
  end if;
  insert into beatroom_invites(room_id, sender_id, recipient_id, beat_key, bars, turn_on)
  values (_room, auth.uid(), rid, _beat, coalesce(_bars, 8), coalesce(_turn_on, true)) returning id into iid;
  perform notify(rid, auth.uid(), 'beatroom_invite', iid::text, 'Freestyle invite', u || ' has invited you to freestyle.');
  return iid;
end $f$;

CREATE OR REPLACE FUNCTION public.invited_to_room(_room text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
  select exists (select 1 from beatroom_invites where room_id = _room and recipient_id = auth.uid() and status in ('pending','accepted'))
$f$;

DROP POLICY IF EXISTS "View public or own lives" ON public.live_sessions;
CREATE POLICY "View public or own lives" ON public.live_sessions FOR SELECT TO authenticated
USING (visibility = 'public' OR auth.uid() = host_id OR auth.uid() = ANY (participant_ids) OR public.invited_to_room(room_id));