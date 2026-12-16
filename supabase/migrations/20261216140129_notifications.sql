-- Notifications: someone snapped, commented on, or followed you.
-- Rows are written only by the triggers below; users can read them and mark them read.

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('snap', 'comment', 'follow')),
  activity_id uuid references public.activities (id) on delete cascade,
  comment_id bigint references public.comments (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_actor_idx on public.notifications (actor_id);
create index notifications_activity_idx on public.notifications (activity_id);
create index notifications_comment_idx on public.notifications (comment_id);

alter table public.notifications enable row level security;
create policy "read own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "mark own notifications read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "clear own notifications" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Snaps ----------------------------------------------------------------------------
create function public.notify_snap() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  if tg_op = 'INSERT' then
    select user_id into owner from public.activities where id = new.activity_id;
    if owner is not null and owner <> new.user_id then
      insert into public.notifications (user_id, actor_id, kind, activity_id)
      values (owner, new.user_id, 'snap', new.activity_id);
    end if;
    return new;
  else
    delete from public.notifications
    where kind = 'snap' and activity_id = old.activity_id and actor_id = old.user_id;
    return old;
  end if;
end $$;
create trigger snaps_notify after insert or delete on public.snaps
  for each row execute function public.notify_snap();

-- Comments (deleting a comment removes its notification via the FK) ---------------
create function public.notify_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  select user_id into owner from public.activities where id = new.activity_id;
  if owner is not null and owner <> new.user_id then
    insert into public.notifications (user_id, actor_id, kind, activity_id, comment_id)
    values (owner, new.user_id, 'comment', new.activity_id, new.id);
  end if;
  return new;
end $$;
create trigger comments_notify after insert on public.comments
  for each row execute function public.notify_comment();

-- Follows ----------------------------------------------------------------------------
create function public.notify_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, actor_id, kind)
    values (new.following_id, new.follower_id, 'follow');
    return new;
  else
    delete from public.notifications
    where kind = 'follow' and user_id = old.following_id and actor_id = old.follower_id;
    return old;
  end if;
end $$;
create trigger follows_notify after insert or delete on public.follows
  for each row execute function public.notify_follow();

revoke execute on function public.notify_snap(), public.notify_comment(), public.notify_follow() from public, anon, authenticated;
