-- Basil: initial schema
-- Applied to the hosted project via the Supabase connector (version 20261216020839).

-------------------------------------------------------------------------------
-- Tables
-------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default '' check (char_length(display_name) <= 50),
  bio text not null default '' check (char_length(bio) <= 300),
  avatar_path text,
  timezone text not null default 'UTC',
  created_at timestamptz not null default now()
);

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index follows_following_idx on public.follows (following_id);

-- Main activity types are curated (seeded below); tags are user-created and shared per type.
create table public.activity_types (
  id text primary key,
  name text not null,
  emoji text not null,
  sort int not null default 0
);

create table public.tags (
  id bigint generated always as identity primary key,
  type_id text not null references public.activity_types (id),
  name text not null check (char_length(name) between 1 and 30),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index tags_type_name_idx on public.tags (type_id, lower(name));

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  type_id text not null references public.activity_types (id),
  title text not null default '' check (char_length(title) <= 120),
  description text not null default '' check (char_length(description) <= 5000),
  started_at timestamptz not null default now(),
  duration_seconds int not null check (duration_seconds between 0 and 86400),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index activities_user_started_idx on public.activities (user_id, started_at desc);

create table public.activity_tags (
  activity_id uuid not null references public.activities (id) on delete cascade,
  tag_id bigint not null references public.tags (id) on delete cascade,
  primary key (activity_id, tag_id)
);
create index activity_tags_tag_idx on public.activity_tags (tag_id);

create table public.activity_media (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('image', 'video', 'audio')),
  path text not null unique,
  mime text not null default '',
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index activity_media_activity_idx on public.activity_media (activity_id, position);

create table public.snaps (
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);

create table public.comments (
  id bigint generated always as identity primary key,
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index comments_activity_idx on public.comments (activity_id, created_at);

-------------------------------------------------------------------------------
-- Functions & triggers
-------------------------------------------------------------------------------

-- Create a profile row whenever someone signs up. Username etc. come from signUp() metadata.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, display_name, timezone)
  values (
    new.id,
    lower(new.raw_user_meta_data ->> 'username'),
    coalesce(new.raw_user_meta_data ->> 'display_name', ''),
    coalesce(new.raw_user_meta_data ->> 'timezone', 'UTC')
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger activities_touch before update on public.activities
  for each row execute function public.touch_updated_at();

-- Can the current user see this activity?
create function public.can_view_activity(aid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.activities a
    where a.id = aid and (a.visibility = 'public' or a.user_id = auth.uid())
  );
$$;

create function public.owns_activity(aid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.activities a where a.id = aid and a.user_id = auth.uid());
$$;

-- Can the current user read this storage object in the private media bucket?
create function public.can_view_media(object_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.activity_media m
    join public.activities a on a.id = m.activity_id
    where m.path = object_path and (a.visibility = 'public' or a.user_id = auth.uid())
  );
$$;

-- Lets the signup form check a username before an account exists.
create function public.username_available(name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where username = lower(name));
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- Deletes the caller's account (profile and all their data cascade).
-- The client removes their storage files first via the Storage API.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.delete_my_account() from anon, public;
grant execute on function public.delete_my_account() to authenticated;

-------------------------------------------------------------------------------
-- Row level security
-------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.follows enable row level security;
alter table public.activity_types enable row level security;
alter table public.tags enable row level security;
alter table public.activities enable row level security;
alter table public.activity_tags enable row level security;
alter table public.activity_media enable row level security;
alter table public.snaps enable row level security;
alter table public.comments enable row level security;

create policy "profiles readable" on public.profiles for select to authenticated using (true);
create policy "update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "follows readable" on public.follows for select to authenticated using (true);
create policy "follow as self" on public.follows for insert to authenticated
  with check (follower_id = auth.uid());
create policy "unfollow as self" on public.follows for delete to authenticated
  using (follower_id = auth.uid());

create policy "types readable" on public.activity_types for select to authenticated using (true);

create policy "tags readable" on public.tags for select to authenticated using (true);
create policy "create tags" on public.tags for insert to authenticated
  with check (created_by = auth.uid());

create policy "view public or own activities" on public.activities for select to authenticated
  using (visibility = 'public' or user_id = auth.uid());
create policy "create own activities" on public.activities for insert to authenticated
  with check (user_id = auth.uid());
create policy "update own activities" on public.activities for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own activities" on public.activities for delete to authenticated
  using (user_id = auth.uid());

create policy "view activity tags" on public.activity_tags for select to authenticated
  using (public.can_view_activity(activity_id));
create policy "tag own activities" on public.activity_tags for insert to authenticated
  with check (public.owns_activity(activity_id));
create policy "untag own activities" on public.activity_tags for delete to authenticated
  using (public.owns_activity(activity_id));

create policy "view activity media" on public.activity_media for select to authenticated
  using (public.can_view_activity(activity_id));
create policy "add media to own activities" on public.activity_media for insert to authenticated
  with check (user_id = auth.uid() and public.owns_activity(activity_id));
create policy "update own media" on public.activity_media for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own media" on public.activity_media for delete to authenticated
  using (user_id = auth.uid());

create policy "view snaps" on public.snaps for select to authenticated
  using (public.can_view_activity(activity_id));
create policy "snap" on public.snaps for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_activity(activity_id));
create policy "unsnap" on public.snaps for delete to authenticated
  using (user_id = auth.uid());

create policy "view comments" on public.comments for select to authenticated
  using (public.can_view_activity(activity_id));
create policy "comment" on public.comments for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_activity(activity_id));
create policy "edit own comments" on public.comments for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own comments or comments on own activity" on public.comments
  for delete to authenticated
  using (user_id = auth.uid() or public.owns_activity(activity_id));

-------------------------------------------------------------------------------
-- Storage
-------------------------------------------------------------------------------
-- avatars: public bucket, path = <user_id>/<file>
-- media:   private bucket, path = <user_id>/<activity_id>/<file>, read via signed URLs

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5242880, array['image/*']),
  ('media', 'media', false, 26214400, array['image/*', 'video/*', 'audio/*'])
on conflict (id) do nothing;

create policy "upload own avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "update own avatar" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "upload own media" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "read visible media" on storage.objects for select to authenticated
  using (
    bucket_id = 'media'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.can_view_media(name))
  );
create policy "delete own media" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-------------------------------------------------------------------------------
-- Seed data
-------------------------------------------------------------------------------

insert into public.activity_types (id, name, emoji, sort) values
  ('music', 'Music', '🎵', 1),
  ('writing', 'Writing', '✍️', 2),
  ('drawing', 'Drawing', '✏️', 3),
  ('painting', 'Painting', '🎨', 4),
  ('film', 'Film', '🎬', 5),
  ('photography', 'Photography', '📷', 6),
  ('design', 'Design', '📐', 7),
  ('dance', 'Dance', '💃', 8),
  ('craft', 'Craft', '🧶', 9),
  ('other', 'Other', '✨', 10);

insert into public.tags (type_id, name) values
  ('music', 'practice'), ('music', 'production'), ('music', 'songwriting'), ('music', 'mixing'),
  ('music', 'sound design'), ('music', 'ear training'), ('music', 'guitar'), ('music', 'piano'),
  ('music', 'vocals'), ('music', 'drums'), ('music', 'bass'), ('music', 'synth'),
  ('writing', 'fiction'), ('writing', 'poetry'), ('writing', 'journaling'),
  ('writing', 'screenwriting'), ('writing', 'essay'), ('writing', 'lyrics'),
  ('drawing', 'sketching'), ('drawing', 'figure'), ('drawing', 'digital'), ('drawing', 'ink'),
  ('painting', 'watercolor'), ('painting', 'oil'), ('painting', 'acrylic'), ('painting', 'gouache'),
  ('film', 'shooting'), ('film', 'editing'), ('film', 'color grading'), ('film', 'storyboarding'),
  ('photography', 'street'), ('photography', 'portrait'), ('photography', 'landscape'),
  ('photography', 'editing'),
  ('design', 'graphic'), ('design', 'ui'), ('design', 'type'),
  ('dance', 'choreography'), ('dance', 'practice'),
  ('craft', 'knitting'), ('craft', 'ceramics'), ('craft', 'woodworking');
