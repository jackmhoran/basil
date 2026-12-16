-- Private accounts and follow requests.
-- Accounts are private by default: you see someone's sessions only after they accept your follow request.
-- Public accounts (opt-in in Settings) accept follows automatically.

alter table public.profiles add column is_private boolean not null default true;
update public.profiles set is_private = true;

alter table public.follows add column status text not null default 'accepted' check (status in ('pending', 'accepted'));
alter table public.follows alter column status set default 'pending';
create index follows_pending_idx on public.follows (following_id) where status = 'pending';

-- Can the current user see this person's sessions?
create function public.can_see_user(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select uid = (select auth.uid())
    or exists (select 1 from public.profiles p where p.id = uid and not p.is_private)
    or exists (
      select 1 from public.follows f
      where f.follower_id = (select auth.uid()) and f.following_id = uid and f.status = 'accepted'
    );
$$;
revoke execute on function public.can_see_user(uuid) from public, anon;
grant execute on function public.can_see_user(uuid) to authenticated;

create or replace function public.can_view_activity(aid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.activities a
    where a.id = aid
      and (a.user_id = (select auth.uid()) or (a.visibility = 'public' and public.can_see_user(a.user_id)))
  );
$$;

create or replace function public.can_view_media(object_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.activity_media m
    join public.activities a on a.id = m.activity_id
    where m.path = object_path
      and (a.user_id = (select auth.uid()) or (a.visibility = 'public' and public.can_see_user(a.user_id)))
  );
$$;

drop policy "view public or own activities" on public.activities;
create policy "view own or visible activities" on public.activities for select to authenticated
  using (user_id = (select auth.uid()) or (visibility = 'public' and public.can_see_user(user_id)));

-- Follows: requests are visible only to the two people involved.
drop policy "follows readable" on public.follows;
create policy "follows readable" on public.follows for select to authenticated
  using (status = 'accepted' or follower_id = (select auth.uid()) or following_id = (select auth.uid()));
drop policy "unfollow as self" on public.follows;
create policy "unfollow, cancel, decline or remove" on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()) or following_id = (select auth.uid()));
create policy "accept requests" on public.follows for update to authenticated
  using (following_id = (select auth.uid())) with check (following_id = (select auth.uid()) and status = 'accepted');
grant update (status) on public.follows to authenticated;

-- The server decides whether a new follow is a request.
create function public.follow_set_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.status := case
    when exists (select 1 from public.profiles where id = new.following_id and not is_private) then 'accepted'
    else 'pending' end;
  return new;
end $$;
create trigger follows_set_status before insert on public.follows
  for each row execute function public.follow_set_status();

-- Going public accepts everyone waiting.
create function public.accept_pending_on_public() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.is_private and not new.is_private then
    update public.follows set status = 'accepted' where following_id = new.id and status = 'pending';
  end if;
  return new;
end $$;
create trigger profiles_accept_pending after update of is_private on public.profiles
  for each row execute function public.accept_pending_on_public();

-- Notifications for requests and acceptances.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('snap', 'comment', 'follow', 'follow_request', 'follow_accept'));

create or replace function public.notify_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, actor_id, kind)
    values (new.following_id, new.follower_id, case when new.status = 'pending' then 'follow_request' else 'follow' end);
    return new;
  elsif tg_op = 'UPDATE' then
    if old.status = 'pending' and new.status = 'accepted' then
      update public.notifications set kind = 'follow'
      where kind = 'follow_request' and user_id = new.following_id and actor_id = new.follower_id;
      insert into public.notifications (user_id, actor_id, kind)
      values (new.follower_id, new.following_id, 'follow_accept');
    end if;
    return new;
  else
    delete from public.notifications
    where (kind in ('follow', 'follow_request') and user_id = old.following_id and actor_id = old.follower_id)
       or (kind = 'follow_accept' and user_id = old.follower_id and actor_id = old.following_id);
    return old;
  end if;
end $$;
drop trigger follows_notify on public.follows;
create trigger follows_notify after insert or update or delete on public.follows
  for each row execute function public.notify_follow();

-- Who posted a session you can't see (for shared links to private accounts). Reveals only the owner's public card.
create function public.activity_owner(aid uuid)
returns table (id uuid, username text, display_name text, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.avatar_path
  from public.activities a join public.profiles p on p.id = a.user_id
  where a.id = aid;
$$;
revoke execute on function public.activity_owner(uuid) from public, anon;
grant execute on function public.activity_owner(uuid) to authenticated;

-- Sign-ups from Google have no username: make one from the email, unique, editable later in Settings.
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
  insert into public.profiles (id, username, display_name, timezone)
  values (
    new.id,
    candidate,
    left(coalesce(nullif(meta ->> 'display_name', ''), meta ->> 'full_name', meta ->> 'name', ''), 50),
    coalesce(meta ->> 'timezone', 'UTC')
  );
  return new;
end $$;

revoke execute on function public.follow_set_status(), public.accept_pending_on_public(), public.notify_follow(), public.handle_new_user() from public, anon, authenticated;
