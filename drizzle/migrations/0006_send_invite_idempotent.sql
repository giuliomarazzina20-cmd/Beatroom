CREATE OR REPLACE FUNCTION public.send_invite(_to_username text, _room text, _beat text, _bars integer, _turn_on boolean)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare rid uuid; rrole user_role; iid uuid; u text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id, role into rid, rrole from profiles where username = _to_username;
  if rid is null or rid = auth.uid() then return null; end if;
  if rrole = 'producer' then return null; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text || rid::text));
  update beatroom_invites set status = 'expired' where recipient_id = rid and status = 'pending' and expires_at < now();
  -- Idempotent: an active invite from the same sender to the same person is reused, never duplicated
  select id into iid from beatroom_invites where sender_id = auth.uid() and recipient_id = rid and status = 'pending' order by created_at desc limit 1;
  if iid is not null then return iid; end if;
  insert into beatroom_invites(room_id, sender_id, recipient_id, beat_key, bars, turn_on)
  values (_room, auth.uid(), rid, _beat, coalesce(_bars, 8), coalesce(_turn_on, true)) returning id into iid;
  select username into u from profiles where id = auth.uid();
  begin
    perform notify(rid, auth.uid(), 'beatroom_invite', iid::text, 'Beatroom', '@' || u || ' wants to do some freestyle!');
  exception when others then null;
  end;
  return iid;
end $function$;

CREATE OR REPLACE FUNCTION public.cancel_room_invites(_room text)
 RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$
  update notifications set read = true where type = 'beatroom_invite' and entity_id in (select id::text from beatroom_invites where sender_id = auth.uid() and room_id = _room and status = 'pending');
  update beatroom_invites set status = 'cancelled' where sender_id = auth.uid() and room_id = _room and status = 'pending';
$function$;