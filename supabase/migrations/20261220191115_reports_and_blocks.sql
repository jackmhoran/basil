-- Report and block: required by the App Store for apps with user-generated content.
-- Blocking hides both people from each other everywhere and removes any follow between them.
-- Reports are write-only for users; they are read from the Supabase dashboard (table: reports).

-- Helpers that policies need but the Data API must not expose live here.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Blocks -----------------------------------------------------------------------------
create table public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);
alter table public.blocks enable row level security;

-- Is there a block between the current user and this person, in either direction?
create function private.blocked_with(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = uid)
       or (b.blocker_id = uid and b.blocked_id = (select auth.uid()))
  );
$$;
revoke execute on function private.blocked_with(uuid) from public, anon;
grant execute on function private.blocked_with(uuid) to authenticated;

-- Only the blocker can see a block, so nobody can look up who blocked them.
create policy "see own blocks" on public.blocks for select to authenticated
  using (blocker_id = (select auth.uid()));
create policy "block as self" on public.blocks for insert to authenticated
  with check (
    blocker_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = blocked_id)
  );
create policy "unblock as self" on public.blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));
grant select, insert, delete on public.blocks to authenticated;

create function public.block_cleanup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and following_id = new.blocked_id)
     or (follower_id = new.blocked_id and following_id = new.blocker_id);
  return new;
end $$;
revoke execute on function public.block_cleanup() from public, anon, authenticated;
create trigger blocks_cleanup after insert on public.blocks
  for each row execute function public.block_cleanup();

-- Blocked profiles are hidden, so the "Blocked accounts" list needs its own door.
create function public.my_blocks()
returns table (id uuid, username text, display_name text, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.avatar_path
  from public.blocks b join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = (select auth.uid())
  order by b.created_at desc;
$$;
revoke execute on function public.my_blocks() from public, anon;
grant execute on function public.my_blocks() to authenticated;

-- Apply blocks everywhere people or their content show up. ------------------------------
alter policy "profiles readable" on public.profiles
  using (
    id = (select auth.uid())
    or (is_test = (select public.viewer_is_test()) and not private.blocked_with(id))
  );

-- Sessions, media, storage files and projects all go through this one.
create or replace function public.can_see_user(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select uid = (select auth.uid())
    or (
      not private.blocked_with(uid)
      and (
        exists (select 1 from public.profiles p where p.id = uid and not p.is_private and p.is_test = public.viewer_is_test())
        or exists (
          select 1 from public.follows f
          where f.follower_id = (select auth.uid()) and f.following_id = uid and f.status = 'accepted'
        )
      )
    );
$$;

alter policy "view snaps" on public.snaps
  using (public.can_view_activity(activity_id) and not private.blocked_with(user_id));
alter policy "view comments" on public.comments
  using (public.can_view_activity(activity_id) and not private.blocked_with(user_id));

alter policy "read own notifications" on public.notifications
  using (user_id = (select auth.uid()) and not private.blocked_with(actor_id));

create or replace function public.activity_owner(aid uuid)
returns table (id uuid, username text, display_name text, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.avatar_path
  from public.activities a join public.profiles p on p.id = a.user_id
  where a.id = aid and p.is_test = public.viewer_is_test() and not private.blocked_with(p.id);
$$;

-- Reports -------------------------------------------------------------------------------
create table public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid references public.profiles (id) on delete set null,
  reported_user_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('activity', 'comment', 'profile')),
  activity_id uuid references public.activities (id) on delete set null,
  comment_id bigint references public.comments (id) on delete set null,
  reason text not null check (reason in ('spam', 'harassment', 'hate', 'sexual', 'violence', 'self_harm', 'illegal', 'copyright', 'other')),
  details text not null default '' check (char_length(details) <= 1000),
  -- What was reported, kept in case it is edited or deleted before someone looks.
  snapshot text not null default '',
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at timestamptz not null default now()
);
create index reports_open_idx on public.reports (created_at) where status = 'open';
create index reports_reporter_idx on public.reports (reporter_id, created_at);
create index reports_reported_user_idx on public.reports (reported_user_id);
create index reports_activity_idx on public.reports (activity_id);
create index reports_comment_idx on public.reports (comment_id);
-- No policies and no grants: users go through report_content(), the owner uses the dashboard.
alter table public.reports enable row level security;

-- File a report on something the caller can actually see.
create function public.report_content(p_kind text, p_target text, p_reason text, p_details text default '')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  owner uuid;
  aid uuid;
  cid bigint;
  snap text;
begin
  if me is null then raise exception 'Sign in to report something'; end if;
  if (select count(*) from public.reports r where r.reporter_id = me and r.created_at > now() - interval '1 day') >= 30 then
    raise exception 'You have sent a lot of reports today. Please try again tomorrow.';
  end if;

  if p_kind = 'activity' then
    select a.user_id, a.id, left(a.title || E'\n' || a.description, 2000) into owner, aid, snap
    from public.activities a where a.id = p_target::uuid and public.can_view_activity(a.id);
  elsif p_kind = 'comment' then
    select c.user_id, c.activity_id, c.id, c.body into owner, aid, cid, snap
    from public.comments c
    where c.id = p_target::bigint and public.can_view_activity(c.activity_id) and not private.blocked_with(c.user_id);
  elsif p_kind = 'profile' then
    select p.id, left('@' || p.username || E'\n' || p.display_name || E'\n' || p.bio, 2000) into owner, snap
    from public.profiles p
    where p.id = p_target::uuid and p.is_test = public.viewer_is_test() and not private.blocked_with(p.id);
  end if;

  if owner is null then raise exception 'That isn''t available anymore'; end if;
  if owner = me then raise exception 'You can''t report yourself'; end if;

  insert into public.reports (reporter_id, reported_user_id, kind, activity_id, comment_id, reason, details, snapshot)
  values (me, owner, p_kind, aid, cid, p_reason, left(coalesce(btrim(p_details), ''), 1000), coalesce(snap, ''));
end $$;
revoke execute on function public.report_content(text, text, text, text) from public, anon;
grant execute on function public.report_content(text, text, text, text) to authenticated;
