-- One-time migration: history rows know their project (Totaux and Historique follow the open project).
--
-- How to run (Supabase > SQL Editor), in this order, right before the matching app version is published:
--   1. this file
--   2. sql/history.sql  (triggers that fill the new columns; idempotent)
-- Everything below runs in a single transaction: if anything fails, nothing changes. Safe to run again
-- (it only fills rows whose project is still empty).
--
-- What it does:
--   1. adds history.project_id (project concerned) and history.old_project_id (a day moved: the project it left);
--   2. fills them on existing rows, from what the rows already say:
--      a. attendance rows written before projects existed: the user's first project (« Chantier principal »,
--         every day was attached to it by the projects migration);
--      b. « Ajouté au projet « X » » / « Retiré du projet « X » »: project X;
--      c. new attendance day « … · X »: project X;
--      d. day moved « projet « A » → « B » »: project B, old project A;
--      e. other attendance rows (status / payment change, day erased): the project of the latest earlier row
--         of the same worker and day.
--   A project is found by its current name, only when no other project of the user has the same name.
--   Rows left empty (project since renamed or deleted, worker card changes) are shown in the history of the
--   projects whose team includes the worker.

begin;

-- 1. Columns (no foreign key, like worker_id: the row stays when the project is deleted)
alter table public.history add column if not exists project_id uuid;
alter table public.history add column if not exists old_project_id uuid;

-- Projects that can be found by name (unique name per user)
create temporary table named_projects on commit drop as
select user_id, name, (array_agg(id))[1] as id
from public.projects group by user_id, name having count(*) = 1;

-- 2a. Before projects existed
update public.history h
set project_id = f.id
from (select distinct on (user_id) user_id, id, created_at from public.projects order by user_id, created_at, id) f
where h.project_id is null and h.entity = 'attendance' and h.user_id = f.user_id and h.at < f.created_at;

-- 2b. Worker attached to / detached from a project
update public.history h
set project_id = n.id
from named_projects n
where h.project_id is null and h.entity = 'worker' and h.user_id = n.user_id
  and h.detail in ('Ajouté au projet « ' || n.name || ' »', 'Retiré du projet « ' || n.name || ' »');

-- 2c. New attendance day: « Journée, payé · X » (longest matching name wins)
update public.history h
set project_id = (select n.id from named_projects n
                  where n.user_id = h.user_id and right(h.detail, char_length(n.name) + 3) = ' · ' || n.name
                  order by char_length(n.name) desc limit 1)
where h.project_id is null and h.entity = 'attendance' and h.action = 'insert';

-- 2d. Day moved: « …, projet « A » → « B » » (always the last change of the sentence)
update public.history h
set project_id = (select n.id from named_projects n
                  where n.user_id = h.user_id and right(h.detail, char_length(n.name) + 6) = '→ « ' || n.name || ' »'
                  order by char_length(n.name) desc limit 1),
    old_project_id = (select n.id from named_projects n
                      where n.user_id = h.user_id and position('projet « ' || n.name || ' » → « ' in h.detail) > 0
                      order by char_length(n.name) desc limit 1)
where h.project_id is null and h.entity = 'attendance' and h.action = 'update' and h.detail like '%projet « %';

-- 2e. Status / payment change, day erased: same project as the latest earlier row of that worker and day
update public.history h
set project_id = (select e.project_id from public.history e
                  where e.user_id = h.user_id and e.entity = 'attendance' and e.worker_id = h.worker_id and e.day = h.day
                    and e.project_id is not null and (e.at, e.id) < (h.at, h.id)
                  order by e.at desc, e.id desc limit 1)
where h.project_id is null and h.entity = 'attendance' and h.action <> 'insert' and h.detail not like '%projet « %';

commit;
