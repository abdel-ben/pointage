-- One-time migration: projects (building sites) on an existing database.
--
-- How to run (Supabase > SQL Editor), in this order, right before the matching app version is published:
--   1. this file
--   2. sql/schema.sql   (idempotent: nothing new to create, keeps the reference in sync)
--   3. sql/history.sql  (history triggers that mention projects)
-- Everything below runs in a single transaction: if anything fails, nothing changes.
--
-- What it does:
--   1. creates the projects table (same as sql/schema.sql);
--   2. creates one default project "Chantier principal" for every user who already has workers or attendance;
--   3. creates project_workers (workers attached to projects) and attaches every existing worker to the default project;
--   4. adds attendance.project_id, attaches every existing day to its user's default project, then makes it required;
--   5. RLS on projects and project_workers; the attendance policy also checks that the project belongs to the user.
-- Model: a worker can be attached to several projects, but is recorded on one project per day
-- (the unique (worker_id, day) constraint is unchanged).

begin;

-- 1. Projects table
create table if not exists public.projects (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null constraint projects_name_check check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);
create index if not exists projects_user_idx on public.projects (user_id);

-- 2. Default project per existing user (the name is shown in the French UI)
insert into public.projects (user_id, name)
select u.user_id, 'Chantier principal'
from (select user_id from public.workers union select user_id from public.attendance) u
where not exists (select 1 from public.projects p where p.user_id = u.user_id);

-- 3. Workers attached to a project (a worker can be on several projects); existing workers go to the default one
create table if not exists public.project_workers (
  project_id uuid not null references public.projects (id) on delete cascade,
  worker_id  uuid not null references public.workers (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, worker_id)
);
create index if not exists project_workers_worker_idx on public.project_workers (worker_id);

insert into public.project_workers (project_id, worker_id, user_id)
select (select p.id from public.projects p where p.user_id = w.user_id order by p.created_at, p.id limit 1), w.id, w.user_id
from public.workers w
on conflict do nothing;

-- 4. Project reference on attendance days
alter table public.attendance add column if not exists project_id uuid references public.projects (id) on delete restrict;

-- (The current history trigger only logs status/payment changes, so this update writes no history rows;
--  the new trigger from sql/history.sql also ignores a null → project change.)
update public.attendance a
set project_id = (select p.id from public.projects p where p.user_id = a.user_id order by p.created_at, p.id limit 1)
where a.project_id is null;

alter table public.attendance alter column project_id set not null;
create index if not exists attendance_project_idx on public.attendance (project_id);

-- 5. Security
alter table public.projects enable row level security;
alter table public.project_workers enable row level security;

drop policy if exists "projects: own rows" on public.projects;
create policy "projects: own rows" on public.projects
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "project_workers: own rows" on public.project_workers;
create policy "project_workers: own rows" on public.project_workers
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id
              and exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
              and exists (select 1 from public.workers w where w.id = worker_id and w.user_id = auth.uid()));

drop policy if exists "attendance: own rows" on public.attendance;
create policy "attendance: own rows" on public.attendance
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id
              and exists (select 1 from public.workers w where w.id = worker_id and w.user_id = auth.uid())
              and exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()));

grant select, insert, update, delete on public.projects, public.project_workers to authenticated;

commit;
