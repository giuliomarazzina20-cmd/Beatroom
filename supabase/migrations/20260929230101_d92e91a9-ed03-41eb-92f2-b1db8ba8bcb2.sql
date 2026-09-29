create table public.beats (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  cover_url text,
  bpm int not null check (bpm between 40 and 220),
  genre text not null,
  mood text not null default '',
  description text not null default '',
  duration_secs int not null default 180 check (duration_secs between 10 and 1200),
  file_name text not null default '',
  plays int not null default 0,
  uses int not null default 0,
  saves int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.beats to authenticated;
grant all on public.beats to service_role;
alter table public.beats enable row level security;
create policy "Signed-in users can view beats" on public.beats for select to authenticated using (true);
create policy "Producers publish own beats" on public.beats for insert to authenticated with check (
  auth.uid() = producer_id and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('producer','both'))
);
create policy "Producers edit own beats" on public.beats for update to authenticated using (auth.uid() = producer_id) with check (auth.uid() = producer_id);
create policy "Producers delete own beats" on public.beats for delete to authenticated using (auth.uid() = producer_id);
create index beats_producer_idx on public.beats(producer_id, created_at desc);

create or replace function public.update_updated_at_column() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end; $$;
create trigger beats_updated_at before update on public.beats for each row execute function public.update_updated_at_column();