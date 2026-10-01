CREATE OR REPLACE FUNCTION public.on_beat_comment_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
declare p uuid; u text;
begin
  select producer_id into p from beats where id = new.beat_id;
  select username into u from profiles where id = new.user_id;
  perform notify(p, new.user_id, 'beat_comment', 'db:' || new.beat_id, 'New comment', '@' || u || ' commented on your beat.');
  return new;
end; $f$;

CREATE OR REPLACE FUNCTION public.on_beat_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
declare n text;
begin
  select coalesce(display_name, username) into n from profiles where id = new.producer_id;
  insert into notifications(recipient_id, actor_id, type, entity_id, title, body)
  select f.follower_id, new.producer_id, 'producer_new_beat', 'db:' || new.id, 'New beat', n || ' has just published a new beat.'
  from follows f where f.following_id = new.producer_id;
  return new;
end; $f$;

CREATE OR REPLACE FUNCTION public.on_beat_rating_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
declare p uuid;
begin
  select producer_id into p from beats where id = new.beat_id;
  perform notify(p, new.reviewer_id, 'beat_rating', 'db:' || new.beat_id, 'Beat rating',
    'Your beat has been rated ' || new.rating || case when new.rating = 1 then ' star ⭐️' else ' stars ⭐️' end);
  return new;
end; $f$;

CREATE OR REPLACE FUNCTION public.on_saved_beat_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
declare bid uuid; p uuid; u text;
begin
  if tg_op = 'INSERT' then
    if new.beat_key like 'db:%' then
      bid := substring(new.beat_key from 4)::uuid;
      update beats set saves = saves + 1 where id = bid returning producer_id into p;
      if p is not null then
        select username into u from profiles where id = new.user_id;
        perform notify(p, new.user_id, 'saved_beat', new.beat_key, 'Beat saved', '@' || u || ' saved your beat.');
      end if;
    end if;
    return new;
  else
    if old.beat_key like 'db:%' then
      update beats set saves = greatest(0, saves - 1) where id = substring(old.beat_key from 4)::uuid;
    end if;
    return old;
  end if;
exception when invalid_text_representation then return coalesce(new, old);
end; $f$;

CREATE OR REPLACE FUNCTION public.record_beat_use(_beat uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
declare p uuid;
begin
  if auth.uid() is null then return; end if;
  update beats set uses = uses + 1 where id = _beat returning producer_id into p;
  if p is not null and p <> auth.uid() and not exists (
    select 1 from notifications where recipient_id = p and type = 'beat_used' and entity_id = 'db:' || _beat and created_at > now() - interval '1 hour'
  ) then
    perform notify(p, auth.uid(), 'beat_used', 'db:' || _beat, 'Beat used', 'Your beat was used in a Beat Room.');
  end if;
end; $f$;

CREATE OR REPLACE FUNCTION public.send_invite(_to_username text, _room text, _beat text, _bars integer, _turn_on boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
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
  perform notify(rid, auth.uid(), 'beatroom_invite', iid::text, 'Freestyle invite', u || ' has invited you to freestyle.');
  return iid;
end $f$;