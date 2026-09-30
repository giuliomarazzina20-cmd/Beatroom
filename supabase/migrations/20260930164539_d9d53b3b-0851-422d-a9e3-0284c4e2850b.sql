create extension if not exists pg_net with schema extensions;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  platform text,
  user_agent text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_used_at timestamptz
);
grant select, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;
alter table public.push_subscriptions enable row level security;
create policy "Own push devices read" on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy "Own push devices delete" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- Re-assigns a device to the signed-in account (a device belongs to one account at a time)
create or replace function public.register_push(_endpoint text, _p256dh text, _auth text, _platform text, _ua text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.push_subscriptions where endpoint = _endpoint and user_id <> auth.uid();
  insert into public.push_subscriptions(user_id, endpoint, p256dh, auth, platform, user_agent)
  values (auth.uid(), _endpoint, _p256dh, _auth, _platform, _ua)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, platform = excluded.platform,
    user_agent = excluded.user_agent, is_active = true, updated_at = now();
end $$;
revoke execute on function public.register_push(text,text,text,text,text) from public, anon;
grant execute on function public.register_push(text,text,text,text,text) to authenticated;

alter table public.notifications add column if not exists pushed_at timestamptz;

-- Every new notification asks the app server to send Web Push (server re-checks the row)
create or replace function public.on_notification_push()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.actor_id is not null and new.actor_id = new.recipient_id then return new; end if;
  perform net.http_post(
    url := 'https://beatroom.lovable.app/api/public/push',
    body := jsonb_build_object('id', new.id),
    headers := '{"Content-Type":"application/json"}'::jsonb
  );
  return new;
exception when others then return new;
end $$;
create trigger notifications_push after insert on public.notifications for each row execute function public.on_notification_push();