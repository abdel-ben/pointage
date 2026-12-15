-- Database schema (paste into Supabase > SQL Editor, then "Run").
-- Workers are attached to projects (building sites), possibly several; a worker has many attendance days,
-- each day belongs to one project. Rule: one attendance row per worker and per day,
-- hence one project per worker and per day.
-- Each signed-in user only sees and changes their own rows (RLS).
-- Run sql/history.sql afterwards for the action history.

create table if not exists public.workers (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null constraint workers_name_check check (length(trim(name)) > 0),
  daily_rate numeric(10,2) not null default 0 constraint workers_daily_rate_check check (daily_rate >= 0),  -- in MAD
  created_at timestamptz not null default now()
);
create index if not exists workers_user_idx on public.workers (user_id);

create table if not exists public.projects (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null constraint projects_name_check check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);
create index if not exists projects_user_idx on public.projects (user_id);

-- Workers attached to a project (a worker can be on several projects)
create table if not exists public.project_workers (
  project_id uuid not null references public.projects (id) on delete cascade,
  worker_id  uuid not null references public.workers (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, worker_id)
);
create index if not exists project_workers_worker_idx on public.project_workers (worker_id);

create table if not exists public.attendance (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  worker_id  uuid not null references public.workers (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete restrict,
  day        date not null,
  status     text not null constraint attendance_status_check check (status in ('full', 'half', 'absent', 'off')),  -- 'off' = rest day
  paid       boolean not null default false,
  -- daily rate at the time of the entry: changing a worker's rate does not touch days already paid
  daily_rate numeric(10,2) not null default 0 constraint attendance_daily_rate_check check (daily_rate >= 0),
  updated_at timestamptz not null default now(),
  unique (worker_id, day),
  -- only worked days can be paid: not an absence, not a rest day
  constraint attendance_only_worked_paid check (not paid or status in ('full', 'half'))
);
create index if not exists attendance_user_day_idx on public.attendance (user_id, day);
create index if not exists attendance_project_idx on public.attendance (project_id);

-- Totals per worker (days, owed, paid), computed by the database
create or replace view public.worker_totals with (security_invoker = true) as
select w.id as worker_id, w.name, w.daily_rate,
       coalesce(sum(case a.status when 'full' then 1 when 'half' then 0.5 else 0 end), 0) as days,
       coalesce(sum(case a.status when 'full' then 1 when 'half' then 0.5 else 0 end * a.daily_rate), 0) as owed,
       coalesce(sum(case when a.paid then case a.status when 'full' then 1 when 'half' then 0.5 else 0 end * a.daily_rate else 0 end), 0) as paid
from public.workers w
left join public.attendance a on a.worker_id = w.id
group by w.id;

-- Security: everyone only gets their own rows
alter table public.workers    enable row level security;
alter table public.attendance enable row level security;
alter table public.projects   enable row level security;
alter table public.project_workers enable row level security;

drop policy if exists "workers: own rows" on public.workers;
create policy "workers: own rows" on public.workers
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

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

-- Recent Supabase projects do not expose new tables automatically
grant select, insert, update, delete on public.workers, public.attendance, public.projects, public.project_workers to authenticated;
grant select on public.worker_totals to authenticated;
