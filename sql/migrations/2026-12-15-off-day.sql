-- One-time migration: "off" attendance status (rest day: day off, public holiday, site closed).
--
-- How to run (Supabase > SQL Editor), right before the matching app version is published:
--   this file only (sql/schema.sql and sql/history.sql already match it; re-running them is harmless).
-- Everything below runs in a single transaction: if anything fails, nothing changes. Safe to run again.
--
-- What it does:
--   1. attendance.status also accepts 'off';
--   2. replaces attendance_absent_not_paid with attendance_only_worked_paid: only 'full' and 'half' days can be paid
--      (existing rows already satisfy it: there is no 'off' row yet and absent days are never paid);
--   3. status_label() (history text, French) shows 'off' as « Repos ».
-- worker_totals needs no change: any status other than 'full' / 'half' already counts 0.

begin;

alter table public.attendance drop constraint if exists attendance_status_check;
alter table public.attendance add constraint attendance_status_check check (status in ('full', 'half', 'absent', 'off'));

alter table public.attendance drop constraint if exists attendance_absent_not_paid;
alter table public.attendance drop constraint if exists attendance_only_worked_paid;
alter table public.attendance add constraint attendance_only_worked_paid check (not paid or status in ('full', 'half'));

create or replace function public.status_label(s text) returns text
language sql immutable set search_path = '' as $$
  select case s when 'full' then 'Journée' when 'half' then '½ journée' when 'absent' then 'Absent' when 'off' then 'Repos' else s end
$$;

commit;
