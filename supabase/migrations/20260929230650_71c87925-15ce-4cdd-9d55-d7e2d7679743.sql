-- Beat ratings
create table public.beat_ratings (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.beats(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  session_id text,
  created_at timestamptz not null default now()
);
grant select, insert on public.beat_ratings to authenticated;
grant all on public.beat_ratings to service_role;
alter table public.beat_ratings enable row level security;
create policy "Signed-in users can view beat ratings" on public.beat_ratings for select to authenticated using (true);
create policy "Users rate as themselves" on public.beat_ratings for insert to authenticated with check (auth.uid() = reviewer_id);
create index beat_ratings_beat_idx on public.beat_ratings(beat_id);

-- Saved beats (beat_key = demo beat id or "db:<uuid>")
create table public.saved_beats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  beat_key text not null check (char_length(beat_key) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (user_id, beat_key)
);
grant select, insert, delete on public.saved_beats to authenticated;
grant all on public.saved_beats to service_role;
alter table public.saved_beats enable row level security;
create policy "Users see own saved beats" on public.saved_beats for select to authenticated using (auth.uid() = user_id);
create policy "Users save as themselves" on public.saved_beats for insert to authenticated with check (auth.uid() = user_id);
create policy "Users unsave own" on public.saved_beats for delete to authenticated using (auth.uid() = user_id);

-- Notifications
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete cascade,
  type text not null check (type in ('new_follower','new_buddy','producer_new_beat','beat_rating','beat_used','saved_beat')),
  entity_id text,
  title text not null,
  body text not null default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
grant select, update, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "Users see own notifications" on public.notifications for select to authenticated using (auth.uid() = recipient_id);
create policy "Users mark own notifications" on public.notifications for update to authenticated using (auth.uid() = recipient_id) with check (auth.uid() = recipient_id);
create policy "Users delete own notifications" on public.notifications for delete to authenticated using (auth.uid() = recipient_id);
create index notifications_recipient_idx on public.notifications(recipient_id, created_at desc);

-- Central helper
create or replace function public.notify(_to uuid, _actor uuid, _type text, _entity text, _title text, _body text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications(recipient_id, actor_id, type, entity_id, title, body)
  select _to, _actor, _type, _entity, _title, _body where _to is distinct from _actor;
$$;
revoke execute on function public.notify(uuid, uuid, text, text, text, text) from public, anon, authenticated;

-- Follow -> new_follower (+ new_buddy both ways when mutual)
create or replace function public.on_follow_insert() returns trigger language plpgsql security definer set search_path = public as $$
declare a text; b text;
begin
  select username into a from profiles where id = new.follower_id;
  select username into b from profiles where id = new.following_id;
  perform notify(new.following_id, new.follower_id, 'new_follower', a, 'New follower', '@' || a || ' started following you.');
  if exists (select 1 from follows where follower_id = new.following_id and following_id = new.follower_id) then
    perform notify(new.following_id, new.follower_id, 'new_buddy', a, 'New Buddy', 'You and @' || a || ' are now Buddies.');
    perform notify(new.follower_id, new.following_id, 'new_buddy', b, 'New Buddy', 'You and @' || b || ' are now Buddies.');
  end if;
  return new;
end; $$;
create trigger follows_notify after insert on public.follows for each row execute function public.on_follow_insert();

-- New beat -> followers of producer
create or replace function public.on_beat_insert() returns trigger language plpgsql security definer set search_path = public as $$
declare n text;
begin
  select display_name into n from profiles where id = new.producer_id;
  insert into notifications(recipient_id, actor_id, type, entity_id, title, body)
  select f.follower_id, new.producer_id, 'producer_new_beat', 'db:' || new.id, n || ' published a new beat', new.title || ' is available now. Try it in a Beat Room.'
  from follows f where f.following_id = new.producer_id;
  return new;
end; $$;
create trigger beats_notify after insert on public.beats for each row execute function public.on_beat_insert();

-- Rating -> producer
create or replace function public.on_beat_rating_insert() returns trigger language plpgsql security definer set search_path = public as $$
declare p uuid; t text; u text;
begin
  select producer_id, title into p, t from beats where id = new.beat_id;
  select username into u from profiles where id = new.reviewer_id;
  perform notify(p, new.reviewer_id, 'beat_rating', 'db:' || new.beat_id, 'New rating', '@' || u || ' rated ' || t || ' ' || new.rating || '★');
  return new;
end; $$;
create trigger beat_ratings_notify after insert on public.beat_ratings for each row execute function public.on_beat_rating_insert();

-- Saves -> counter + notification (published beats only)
create or replace function public.on_saved_beat_change() returns trigger language plpgsql security definer set search_path = public as $$
declare bid uuid; p uuid; t text; u text;
begin
  if tg_op = 'INSERT' then
    if new.beat_key like 'db:%' then
      bid := substring(new.beat_key from 4)::uuid;
      update beats set saves = saves + 1 where id = bid returning producer_id, title into p, t;
      if p is not null then
        select username into u from profiles where id = new.user_id;
        perform notify(p, new.user_id, 'saved_beat', new.beat_key, 'New save', '@' || u || ' saved ' || t || '.');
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
end; $$;
create trigger saved_beats_change after insert or delete on public.saved_beats for each row execute function public.on_saved_beat_change();

-- Plays and Beat Room uses (callable by signed-in users)
create or replace function public.record_beat_play(_beat uuid) returns void language sql security definer set search_path = public as $$
  update beats set plays = plays + 1 where id = _beat and auth.uid() is not null;
$$;
create or replace function public.record_beat_use(_beat uuid) returns void language plpgsql security definer set search_path = public as $$
declare p uuid; t text;
begin
  if auth.uid() is null then return; end if;
  update beats set uses = uses + 1 where id = _beat returning producer_id, title into p, t;
  if p is not null and p <> auth.uid() and not exists (
    select 1 from notifications where recipient_id = p and type = 'beat_used' and entity_id = 'db:' || _beat and created_at > now() - interval '1 hour'
  ) then
    perform notify(p, auth.uid(), 'beat_used', 'db:' || _beat, 'New use', t || ' was used in a Beat Room.');
  end if;
end; $$;
revoke execute on function public.record_beat_play(uuid) from public, anon;
revoke execute on function public.record_beat_use(uuid) from public, anon;
grant execute on function public.record_beat_play(uuid) to authenticated;
grant execute on function public.record_beat_use(uuid) to authenticated;

alter publication supabase_realtime add table public.notifications;