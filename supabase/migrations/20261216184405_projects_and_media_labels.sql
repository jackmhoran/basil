-- Projects: the named things people work on across sessions (an album, a novel, a mural).
-- A session can belong to one of its owner's projects; media files get an optional label.

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  type_id text references public.activity_types (id),
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now()
);
create unique index projects_user_name_idx on public.projects (user_id, lower(btrim(name)));
create index projects_user_active_idx on public.projects (user_id, last_active_at desc);
create index projects_type_idx on public.projects (type_id);

alter table public.activities add column project_id uuid references public.projects (id) on delete set null;
create index activities_project_idx on public.activities (project_id, started_at desc);

alter table public.activity_media add column label text not null default '' check (char_length(label) <= 80);

alter table public.projects enable row level security;
create policy "view own or visible projects" on public.projects for select to authenticated
  using (user_id = (select auth.uid()) or public.can_see_user(user_id));
create policy "create own projects" on public.projects for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "update own projects" on public.projects for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own projects" on public.projects for delete to authenticated
  using (user_id = (select auth.uid()));
grant select, insert, delete on public.projects to authenticated;
grant update (name, type_id) on public.projects to authenticated;

-- A session can only go in its owner's project; using a project bumps it to the top of the list.
create function public.activity_project_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.project_id is not null then
    if not exists (select 1 from public.projects where id = new.project_id and user_id = new.user_id) then
      raise exception 'That project belongs to someone else';
    end if;
    update public.projects set last_active_at = greatest(last_active_at, new.started_at) where id = new.project_id;
  end if;
  return new;
end $$;
create trigger activities_project_check before insert or update of project_id, started_at on public.activities
  for each row execute function public.activity_project_check();
revoke execute on function public.activity_project_check() from public, anon, authenticated;
