create table public.freestyles (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  participants text[] not null default '{}',
  beat_key text not null,
  secs integer not null default 0,
  visibility text not null default 'public' check (visibility in ('public','private')),
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.freestyles to authenticated;
grant all on public.freestyles to service_role;
alter table public.freestyles enable row level security;
create policy "View public or own freestyles" on public.freestyles for select to authenticated using (visibility = 'public' or auth.uid() = user_id);
create policy "Users add own freestyles" on public.freestyles for insert to authenticated with check (auth.uid() = user_id);
create policy "Users edit own freestyles" on public.freestyles for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete own freestyles" on public.freestyles for delete to authenticated using (auth.uid() = user_id);
create index freestyles_user_idx on public.freestyles(user_id, created_at desc);