create table public.demo_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
grant select on public.demo_accounts to authenticated;
grant all on public.demo_accounts to service_role;
alter table public.demo_accounts enable row level security;
create policy "Signed-in users can see demo accounts" on public.demo_accounts for select to authenticated using (true);
insert into public.demo_accounts(user_id)
select id from public.profiles where username in ('stesweet','spipix77','weste')
on conflict do nothing;