-- Permanent test accounts (emails basil-test-*@example.com) live in their own world:
-- real people never see, find or follow them, and test accounts never see real people.

alter table public.profiles add column is_test boolean not null default false;

create function public.viewer_is_test() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_test from public.profiles where id = (select auth.uid())), false);
$$;
revoke execute on function public.viewer_is_test() from public, anon;
grant execute on function public.viewer_is_test() to authenticated;

drop policy "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles for select to authenticated
  using (is_test = (select public.viewer_is_test()));

drop policy "follow as self" on public.follows;
create policy "follow as self" on public.follows for insert to authenticated
  with check (
    follower_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = following_id and p.is_test = (select public.viewer_is_test()))
  );

-- Public accounts are only public within their own world.
create or replace function public.can_see_user(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select uid = (select auth.uid())
    or exists (select 1 from public.profiles p where p.id = uid and not p.is_private and p.is_test = public.viewer_is_test())
    or exists (
      select 1 from public.follows f
      where f.follower_id = (select auth.uid()) and f.following_id = uid and f.status = 'accepted'
    );
$$;

create or replace function public.activity_owner(aid uuid)
returns table (id uuid, username text, display_name text, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.avatar_path
  from public.activities a join public.profiles p on p.id = a.user_id
  where a.id = aid and p.is_test = public.viewer_is_test();
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  base text;
  candidate text;
begin
  candidate := lower(meta ->> 'username');
  if candidate is null or candidate !~ '^[a-z0-9_]{3,20}$' or exists (select 1 from public.profiles where username = candidate) then
    base := left(regexp_replace(lower(coalesce(meta ->> 'username', split_part(new.email, '@', 1), 'basil')), '[^a-z0-9_]', '', 'g'), 15);
    if char_length(base) < 3 then base := base || 'basil'; end if;
    candidate := base;
    while exists (select 1 from public.profiles where username = candidate) loop
      candidate := base || (floor(random() * 9000) + 1000)::int::text;
    end loop;
  end if;
  insert into public.profiles (id, username, display_name, timezone, is_test)
  values (
    new.id,
    candidate,
    left(coalesce(nullif(meta ->> 'display_name', ''), meta ->> 'full_name', meta ->> 'name', ''), 50),
    coalesce(meta ->> 'timezone', 'UTC'),
    coalesce(new.email like 'basil-test-%@example.com', false)
  );
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- is_test is set only at sign-up; users can't flip it.
revoke update on public.profiles from authenticated;
grant update (username, display_name, bio, avatar_path, timezone, is_private) on public.profiles to authenticated;
