-- Push notifications (iOS, via APNs).
-- A new notification row calls the `push` edge function, which sends it to the recipient's devices.

create extension if not exists pg_net with schema extensions;

-- Devices --------------------------------------------------------------------------
-- Users never touch this table directly: they go through the two functions below.
create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  environment text not null check (environment in ('sandbox', 'production')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from public, anon, authenticated;
grant select, delete on public.push_tokens to service_role;

-- Registers this device for the signed-in user. A phone can change hands between accounts,
-- so an existing token moves to whoever registered it last. Keeps the 10 newest devices.
create function public.register_push_token(p_token text, p_environment text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  t text := lower(p_token);
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if t is null or t !~ '^[0-9a-f]{64,200}$' then
    raise exception 'invalid push token' using errcode = '22023';
  end if;
  if p_environment is null or p_environment not in ('sandbox', 'production') then
    raise exception 'invalid push environment' using errcode = '22023';
  end if;

  insert into public.push_tokens (token, user_id, environment)
  values (t, me, p_environment)
  on conflict (token) do update
    set user_id = excluded.user_id, environment = excluded.environment, updated_at = now();

  delete from public.push_tokens
  where token in (
    select pt.token from public.push_tokens pt
    where pt.user_id = me and pt.token <> t
    order by pt.updated_at desc, pt.token
    offset 9
  );
end $$;

create function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = lower(p_token) and user_id = (select auth.uid());
$$;

revoke execute on function public.register_push_token(text, text), public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text), public.unregister_push_token(text) to authenticated;

-- Sent at most once: the edge function claims a row by setting pushed_at while it is still null.
alter table public.notifications add column pushed_at timestamptz;

-- What the edge function may read and write.
grant select, update (pushed_at) on public.notifications to service_role;
grant select (id, username, display_name) on public.profiles to service_role;
grant select (id, title) on public.activities to service_role;
grant select (id, body) on public.comments to service_role;

-- Webhook secret: generated here, kept in Vault, never printed ---------------------
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'push_webhook_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'push_webhook_secret');
  end if;
end $$;

-- Lets the edge function check that a call really came from the trigger below.
create function public.check_push_secret(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select sha256(convert_to(s.decrypted_secret, 'UTF8')) = sha256(convert_to(p_secret, 'UTF8'))
     from vault.decrypted_secrets s where s.name = 'push_webhook_secret'),
    false);
$$;
revoke execute on function public.check_push_secret(text) from public, anon, authenticated;
grant execute on function public.check_push_secret(text) to service_role;

-- pg_net sends after commit. Nothing here may ever fail the snap, comment or follow behind it.
create function public.push_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
declare secret text;
begin
  if exists (select 1 from public.push_tokens where user_id = new.user_id) then
    select s.decrypted_secret into secret from vault.decrypted_secrets s where s.name = 'push_webhook_secret';
    if secret is null then
      raise warning 'push not queued: no webhook secret';
    else
      perform net.http_post(
        url := 'https://vedfftrymiskflyplutk.supabase.co/functions/v1/push',
        body := jsonb_build_object('notification_id', new.id),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret),
        timeout_milliseconds := 15000
      );
    end if;
  end if;
  return null;
exception when others then
  raise warning 'push not queued: %', sqlstate;
  return null;
end $$;
revoke execute on function public.push_notification() from public, anon, authenticated;

create trigger notifications_push after insert on public.notifications
  for each row execute function public.push_notification();
