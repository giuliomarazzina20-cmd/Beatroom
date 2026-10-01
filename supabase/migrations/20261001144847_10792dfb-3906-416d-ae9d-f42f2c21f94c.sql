create table public.beatroom_invites (
  id uuid primary key default gen_random_uuid(),
  room_id text not null,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  beat_key text not null,
  bars int not null default 8,
  turn_on boolean not null default true,
  status text not null default 'pending' check (status in ('pending','accepted','declined','expired','cancelled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create unique index beatroom_invites_one_pending on public.beatroom_invites(sender_id, recipient_id, room_id) where status = 'pending';
grant select on public.beatroom_invites to authenticated;
grant all on public.beatroom_invites to service_role;
alter table public.beatroom_invites enable row level security;
create policy "Sender or recipient can view invites" on public.beatroom_invites for select to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

create table public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  push_enabled boolean not null default true,
  freestyle_invites boolean not null default true,
  beat_ratings boolean not null default true,
  followed_producer_new_beats boolean not null default true,
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.notification_preferences to authenticated;
grant all on public.notification_preferences to service_role;
alter table public.notification_preferences enable row level security;
create policy "Own prefs read" on public.notification_preferences for select to authenticated using (auth.uid() = user_id);
create policy "Own prefs insert" on public.notification_preferences for insert to authenticated with check (auth.uid() = user_id);
create policy "Own prefs update" on public.notification_preferences for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create trigger notification_preferences_updated_at before update on public.notification_preferences for each row execute function public.update_updated_at_column();

create or replace function public.send_invite(_to_username text, _room text, _beat text, _bars int, _turn_on boolean)
returns uuid language plpgsql security definer set search_path = public as $$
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
  perform notify(rid, auth.uid(), 'beatroom_invite', iid::text, '🎤 Beat Room invite', '@' || u || ' invited you to freestyle.');
  return iid;
end $$;

create or replace function public.respond_invite(_id uuid, _status text)
returns text language plpgsql security definer set search_path = public as $$
declare r beatroom_invites;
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
  return _status;
end $$;

create or replace function public.cancel_room_invites(_room text)
returns void language sql security definer set search_path = public as $$
  update beatroom_invites set status = 'cancelled' where sender_id = auth.uid() and room_id = _room and status = 'pending';
$$;

create or replace function public.on_beat_rating_insert()
 returns trigger language plpgsql security definer set search_path = public as $$
declare p uuid; t text; u text;
begin
  select producer_id, title into p, t from beats where id = new.beat_id;
  select username into u from profiles where id = new.reviewer_id;
  perform notify(p, new.reviewer_id, 'beat_rating', 'db:' || new.beat_id, '⭐ New beat rating', '@' || u || ' rated ' || t || ' ' || new.rating || '★');
  return new;
end; $$;

create or replace function public.on_beat_insert()
 returns trigger language plpgsql security definer set search_path = public as $$
declare n text;
begin
  select display_name into n from profiles where id = new.producer_id;
  insert into notifications(recipient_id, actor_id, type, entity_id, title, body)
  select f.follower_id, new.producer_id, 'producer_new_beat', 'db:' || new.id, '🎧 New beat', n || ' published a new beat: ' || new.title
  from follows f where f.following_id = new.producer_id;
  return new;
end; $$;