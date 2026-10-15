ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (type = ANY (ARRAY['new_follower','new_buddy','producer_new_beat','beat_rating','beat_used','saved_beat','beat_comment','beatroom_invite','invite_declined']));

CREATE OR REPLACE FUNCTION public.send_invite(_to_username text, _room text, _beat text, _bars integer, _turn_on boolean)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare rid uuid; rrole user_role; iid uuid; u text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id, role into rid, rrole from profiles where username = _to_username;
  if rid is null or rid = auth.uid() then return null; end if;
  if rrole = 'producer' then return null; end if;
  update beatroom_invites set status = 'expired' where recipient_id = rid and status = 'pending' and expires_at < now();
  select id into iid from beatroom_invites where sender_id = auth.uid() and recipient_id = rid and room_id = _room and status = 'pending';
  if iid is not null then return iid; end if;
  -- An older pending invite from the same sender to a different room is replaced (no stale, clickable invites)
  update beatroom_invites set status = 'cancelled' where sender_id = auth.uid() and recipient_id = rid and status = 'pending';
  update notifications set read = true where recipient_id = rid and type = 'beatroom_invite' and actor_id = auth.uid() and read = false;
  insert into beatroom_invites(room_id, sender_id, recipient_id, beat_key, bars, turn_on)
  values (_room, auth.uid(), rid, _beat, coalesce(_bars, 8), coalesce(_turn_on, true)) returning id into iid;
  select username into u from profiles where id = auth.uid();
  begin
    perform notify(rid, auth.uid(), 'beatroom_invite', iid::text, 'Beatroom', '@' || u || ' wants to do some freestyle!');
  exception when others then null;
  end;
  return iid;
end $function$;

CREATE OR REPLACE FUNCTION public.respond_invite(_id uuid, _status text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare r beatroom_invites; u text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into r from beatroom_invites where id = _id and (recipient_id = auth.uid() or sender_id = auth.uid());
  if r.id is null then return 'missing'; end if;
  if r.status <> 'pending' then return r.status; end if;
  if r.expires_at < now() then update beatroom_invites set status = 'expired' where id = _id; return 'expired'; end if;
  if _status = 'cancelled' and r.sender_id = auth.uid() then update beatroom_invites set status = 'cancelled' where id = _id;
  elsif _status in ('accepted','declined') and r.recipient_id = auth.uid() then update beatroom_invites set status = _status where id = _id;
  else return r.status; end if;
  update notifications set read = true where entity_id = _id::text and type = 'beatroom_invite';
  if _status = 'declined' then
    select username into u from profiles where id = r.recipient_id;
    begin
      perform notify(r.sender_id, r.recipient_id, 'invite_declined', u, 'Beatroom', '@' || u || ' declined your freestyle invite.');
    exception when others then null;
    end;
  end if;
  return _status;
end $function$;