-- Action history (paste into Supabase > SQL Editor, then "Run").
-- Run AFTER sql/schema.sql. Safe to run again.
--
-- The database itself writes a history row for every insert, update or delete
-- of a worker or an attendance day (triggers). The app only reads it.
-- Nobody (not even the app) can change or erase the history: there is no write
-- privilege on it, only reading one's own rows.
-- The "detail" column is shown as-is in the app, so it is written in French.

create table if not exists public.history (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  at          timestamptz not null default now(),
  entity      text not null constraint history_entity_check check (entity in ('worker', 'attendance')),
  action      text not null constraint history_action_check check (action in ('insert', 'update', 'delete')),
  worker_id   uuid,          -- no foreign key: the row stays when the worker is deleted
  worker_name text,          -- name at the time of the action
  day         date,          -- attendance day concerned (empty for a worker)
  project_id  uuid,          -- project concerned: the day's project, or the project a worker is attached to / detached from
                             -- (empty for a worker card change); no foreign key, like worker_id
  old_project_id uuid,       -- attendance day moved to another project: the project it left
  detail      text not null  -- readable French sentence, e.g. « Journée → ½ journée »
);
-- Older databases (see sql/migrations/2026-12-15-history-projects.sql)
alter table public.history add column if not exists project_id uuid;
alter table public.history add column if not exists old_project_id uuid;
create index if not exists history_user_at_idx on public.history (user_id, at desc);

-- Readable (French) labels for the app
create or replace function public.status_label(s text) returns text
language sql immutable set search_path = '' as $$
  select case s when 'full' then 'Journée' when 'half' then '½ journée' when 'absent' then 'Absent' when 'off' then 'Repos' else s end
$$;

-- ---------- Workers ----------
create or replace function public.log_worker_changes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  changes text[] := '{}';
begin
  if tg_op = 'INSERT' then
    insert into public.history (user_id, entity, action, worker_id, worker_name, detail)
    values (new.user_id, 'worker', 'insert', new.id, new.name,
            'Ajout (' || trim_scale(new.daily_rate) || ' MAD / jour)');
    return new;

  elsif tg_op = 'UPDATE' then
    if new.name is distinct from old.name then
      changes := changes || ('nom « ' || old.name || ' » → « ' || new.name || ' »');
    end if;
    if new.daily_rate is distinct from old.daily_rate then
      changes := changes || ('salaire ' || trim_scale(old.daily_rate) || ' → ' || trim_scale(new.daily_rate) || ' MAD / jour');
    end if;
    if array_length(changes, 1) > 0 then   -- nothing changed: write nothing
      insert into public.history (user_id, entity, action, worker_id, worker_name, detail)
      values (new.user_id, 'worker', 'update', new.id, new.name, array_to_string(changes, ', '));
    end if;
    return new;

  else -- DELETE
    insert into public.history (user_id, entity, action, worker_id, worker_name, detail)
    values (old.user_id, 'worker', 'delete', old.id, old.name, 'Suppression de la personne et de ses pointages');
    return old;
  end if;
end $$;

drop trigger if exists log_changes on public.workers;
create trigger log_changes after insert or update or delete on public.workers
  for each row execute function public.log_worker_changes();

-- ---------- Workers attached to projects ----------
create or replace function public.log_project_worker_changes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  wname text;
  pname text;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  select w.name into wname from public.workers w where w.id = r.worker_id;
  select p.name into pname from public.projects p where p.id = r.project_id;
  -- Worker or project being deleted: their links go with them, nothing to add
  if wname is null or pname is null then return r; end if;
  insert into public.history (user_id, entity, action, worker_id, worker_name, project_id, detail)
  values (r.user_id, 'worker', 'update', r.worker_id, wname, r.project_id,
          case when tg_op = 'DELETE' then 'Retiré du projet « ' else 'Ajouté au projet « ' end || pname || ' »');
  return r;
end $$;

drop trigger if exists log_changes on public.project_workers;
create trigger log_changes after insert or delete on public.project_workers
  for each row execute function public.log_project_worker_changes();

-- ---------- Attendance ----------
create or replace function public.log_attendance_changes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  wname text;
  project_name text;
  old_project_name text;
  moved_from uuid;
  changes text[] := '{}';
begin
  if tg_op = 'DELETE' then
    select w.name into wname from public.workers w where w.id = old.worker_id;
    -- Worker already deleted: their days go with them, one row is enough (see above)
    if wname is null then return old; end if;
    insert into public.history (user_id, entity, action, worker_id, worker_name, day, project_id, detail)
    values (old.user_id, 'attendance', 'delete', old.worker_id, wname, old.day, old.project_id,
            'Pointage effacé (était ' || public.status_label(old.status) || case when old.paid then ', payé' else '' end || ')');
    return old;
  end if;

  select w.name into wname from public.workers w where w.id = new.worker_id;
  select p.name into project_name from public.projects p where p.id = new.project_id;

  if tg_op = 'INSERT' then
    insert into public.history (user_id, entity, action, worker_id, worker_name, day, project_id, detail)
    values (new.user_id, 'attendance', 'insert', new.worker_id, wname, new.day, new.project_id,
            public.status_label(new.status) || case when new.paid then ', payé' else '' end
            || coalesce(' · ' || project_name, ''));
    return new;
  end if;

  -- UPDATE: only status, payment and project are logged
  -- (the day's rate follows the worker's rate change, which is logged separately).
  if new.status is distinct from old.status then
    changes := changes || (public.status_label(old.status) || ' → ' || public.status_label(new.status));
  end if;
  if new.paid is distinct from old.paid then
    changes := changes || (case when new.paid then 'marqué payé' else 'marqué non payé' end);
  end if;
  -- Day moved to another project (old value null = the projects migration attaching existing days: not logged)
  if old.project_id is not null and new.project_id is distinct from old.project_id then
    moved_from := old.project_id;
    select p.name into old_project_name from public.projects p where p.id = old.project_id;
    changes := changes || ('projet « ' || coalesce(old_project_name, '?') || ' » → « ' || coalesce(project_name, '?') || ' »');
  end if;
  if array_length(changes, 1) > 0 then
    insert into public.history (user_id, entity, action, worker_id, worker_name, day, project_id, old_project_id, detail)
    values (new.user_id, 'attendance', 'update', new.worker_id, wname, new.day, new.project_id, moved_from,
            array_to_string(changes, ', '));
  end if;
  return new;
end $$;

drop trigger if exists log_changes on public.attendance;
create trigger log_changes after insert or update or delete on public.attendance
  for each row execute function public.log_attendance_changes();

-- These functions are for the triggers only: nobody can call them directly.
revoke execute on function public.log_worker_changes()     from public, anon, authenticated;
revoke execute on function public.log_attendance_changes() from public, anon, authenticated;
revoke execute on function public.log_project_worker_changes() from public, anon, authenticated;

-- ---------- Security: read-only, own rows ----------
alter table public.history enable row level security;

drop policy if exists "history: read own rows" on public.history;
create policy "history: read own rows" on public.history
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.history from anon, authenticated;
grant select on public.history to authenticated;
