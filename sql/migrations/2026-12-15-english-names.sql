-- One-time migration: rename the French database objects to English, keeping all data.
--
-- How to run (Supabase > SQL Editor), in this order, right before the matching app version is published:
--   1. this file
--   2. sql/schema.sql   (recreates the view, policies and grants under the new names)
--   3. sql/history.sql  (recreates the history functions and triggers under the new names)
-- Everything below runs in a single transaction: if anything fails, nothing changes.
--
--   travailleurs        -> workers     (nom -> name, salaire_journalier -> daily_rate, cree_le -> created_at)
--   journees            -> attendance  (travailleur_id -> worker_id, jour -> day, statut -> status,
--                                       paye -> paid, salaire_journalier -> daily_rate, modifie_le -> updated_at)
--   totaux_travailleurs -> worker_totals
--   historique          -> history     (quand -> at, objet -> entity, travailleur_id -> worker_id,
--                                       travailleur_nom -> worker_name, jour -> day)
--   values: complet/demi/absent -> full/half/absent ; personne/pointage -> worker/attendance ;
--           ajout/modification/suppression -> insert/update/delete
--   history.detail stays in French: it is displayed as-is in the app.

begin;

-- 1. Drop what depends on the old names (recreated by schema.sql and history.sql)
drop trigger if exists journal on public.travailleurs;
drop trigger if exists journal on public.journees;
drop function if exists public.journal_travailleurs();
drop function if exists public.journal_journees();
drop function if exists public.libelle_statut(text);
drop view if exists public.totaux_travailleurs;
drop policy if exists "travailleurs : les siens" on public.travailleurs;
drop policy if exists "journees : les siennes" on public.journees;
drop policy if exists "historique : lecture des siennes" on public.historique;

-- 2. Tables and columns
alter table public.travailleurs rename to workers;
alter table public.workers rename column nom to name;
alter table public.workers rename column salaire_journalier to daily_rate;
alter table public.workers rename column cree_le to created_at;

alter table public.journees rename to attendance;
alter table public.attendance rename column travailleur_id to worker_id;
alter table public.attendance rename column jour to day;
alter table public.attendance rename column statut to status;
alter table public.attendance rename column paye to paid;
alter table public.attendance rename column salaire_journalier to daily_rate;
alter table public.attendance rename column modifie_le to updated_at;

alter table public.historique rename to history;
alter table public.history rename column quand to at;
alter table public.history rename column objet to entity;
alter table public.history rename column travailleur_id to worker_id;
alter table public.history rename column travailleur_nom to worker_name;
alter table public.history rename column jour to day;
alter sequence if exists public.historique_id_seq rename to history_id_seq;

-- 3. Check constraints: drop them all, translate the stored values, recreate them with English names
do $$
declare r record;
begin
  for r in select conrelid::regclass as tbl, conname from pg_constraint
           where contype = 'c'
             and conrelid in ('public.workers'::regclass, 'public.attendance'::regclass, 'public.history'::regclass)
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

update public.attendance set status = case status when 'complet' then 'full' when 'demi' then 'half' else status end
  where status in ('complet', 'demi');
update public.history set entity = case entity when 'personne' then 'worker' when 'pointage' then 'attendance' else entity end;
update public.history set action = case action when 'ajout' then 'insert' when 'modification' then 'update'
                                               when 'suppression' then 'delete' else action end;

alter table public.workers
  add constraint workers_name_check check (length(trim(name)) > 0),
  add constraint workers_daily_rate_check check (daily_rate >= 0);
alter table public.attendance
  add constraint attendance_status_check check (status in ('full', 'half', 'absent')),
  add constraint attendance_daily_rate_check check (daily_rate >= 0),
  add constraint attendance_absent_not_paid check (not (paid and status = 'absent'));
alter table public.history
  add constraint history_entity_check check (entity in ('worker', 'attendance')),
  add constraint history_action_check check (action in ('insert', 'update', 'delete'));

-- 4. Primary keys, unique and foreign keys: rename to <table>_pkey, <table>_<cols>_key, <table>_<cols>_fkey
do $$
declare r record; new_name text;
begin
  for r in select c.conrelid::regclass as tbl, cl.relname, c.conname, c.contype,
                  (select string_agg(a.attname, '_' order by k.ord)
                     from unnest(c.conkey) with ordinality k(attnum, ord)
                     join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum) as cols
           from pg_constraint c join pg_class cl on cl.oid = c.conrelid
           where c.contype in ('p', 'u', 'f')
             and c.conrelid in ('public.workers'::regclass, 'public.attendance'::regclass, 'public.history'::regclass)
  loop
    new_name := r.relname || case r.contype when 'p' then '_pkey' when 'u' then '_' || r.cols || '_key'
                                            else '_' || r.cols || '_fkey' end;
    if new_name <> r.conname then
      execute format('alter table %s rename constraint %I to %I', r.tbl, r.conname, new_name);
    end if;
  end loop;
end $$;

-- 5. Other indexes
alter index if exists public.travailleurs_user_idx rename to workers_user_idx;
alter index if exists public.journees_user_jour_idx rename to attendance_user_day_idx;
alter index if exists public.historique_user_quand_idx rename to history_user_at_idx;

commit;
