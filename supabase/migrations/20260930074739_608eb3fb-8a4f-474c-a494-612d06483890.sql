create table public.beat_comments (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.beats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default now()
);
create index beat_comments_beat_idx on public.beat_comments(beat_id, created_at desc);
grant select, insert, delete on public.beat_comments to authenticated;
grant all on public.beat_comments to service_role;
alter table public.beat_comments enable row level security;
create policy "Signed-in users can view comments" on public.beat_comments for select to authenticated using (true);
create policy "Users comment as themselves" on public.beat_comments for insert to authenticated with check (auth.uid() = user_id);
create policy "Users delete own comments" on public.beat_comments for delete to authenticated using (auth.uid() = user_id);

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in ('new_follower','new_buddy','producer_new_beat','beat_rating','beat_used','saved_beat','beat_comment'));

create or replace function public.on_beat_comment_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare p uuid; t text; u text;
begin
  select producer_id, title into p, t from beats where id = new.beat_id;
  select username into u from profiles where id = new.user_id;
  perform notify(p, new.user_id, 'beat_comment', 'db:' || new.beat_id, 'New comment', '@' || u || ' commented on ' || t || '.');
  return new;
end; $$;
create trigger beat_comments_notify after insert on public.beat_comments for each row execute function public.on_beat_comment_insert();
alter publication supabase_realtime add table public.beat_comments;