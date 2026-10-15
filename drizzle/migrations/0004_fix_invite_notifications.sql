alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type = any (array['new_follower','new_buddy','producer_new_beat','beat_rating','beat_used','saved_beat','beat_comment','beatroom_invite']));

create or replace function public.send_invite(_to_username text, _room text, _beat text, _bars integer, _turn_on boolean)
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare rid uuid; rrole user_role; iid uuid; u text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id, role into rid, rrole from profiles where username = _to_username;
  if rid is null or rid = auth.uid() then return null; end if;
  if rrole = 'producer' then return null; end if;
  update beatroom_invites set status = 'expired' where recipient_id = rid and status = 'pending' and expires_at < now();
  select id into iid from beatroom_invites where sender_id = auth.uid() and recipient_id = rid and room_id = _room and status = 'pending';
  if iid is not null then return iid; end if;
  insert into beatroom_invites(room_id, sender_id, recipient_id, beat_key, bars, turn_on)
  values (_room, auth.uid(), rid, _beat, coalesce(_bars, 8), coalesce(_turn_on, true)) returning id into iid;
  select username into u from profiles where id = auth.uid();
  -- The invite stays valid even if the notification/push step fails
  begin
    perform notify(rid, auth.uid(), 'beatroom_invite', iid::text, 'Beatroom', '@' || u || ' wants to do some freestyle!');
  exception when others then null;
  end;
  return iid;
end $function$;