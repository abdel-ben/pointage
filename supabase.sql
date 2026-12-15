-- Schéma de la base (à coller dans Supabase > SQL Editor, puis "Run").
-- Deux tables reliées : un travailleur a plusieurs journées.
-- Chaque utilisateur connecté ne voit et ne modifie que ses propres lignes (RLS).

create table if not exists public.travailleurs (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom                text not null check (length(trim(nom)) > 0),
  salaire_journalier numeric(10,2) not null default 0 check (salaire_journalier >= 0),  -- en MAD
  cree_le            timestamptz not null default now()
);
create index if not exists travailleurs_user_idx on public.travailleurs (user_id);

create table if not exists public.journees (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  travailleur_id     uuid not null references public.travailleurs (id) on delete cascade,
  jour               date not null,
  statut             text not null check (statut in ('complet', 'demi', 'absent')),
  paye               boolean not null default false,
  -- salaire du jour au moment du pointage : changer le salaire ne modifie pas les journées déjà payées
  salaire_journalier numeric(10,2) not null default 0 check (salaire_journalier >= 0),
  modifie_le         timestamptz not null default now(),
  unique (travailleur_id, jour),
  check (not (paye and statut = 'absent'))
);
create index if not exists journees_user_jour_idx on public.journees (user_id, jour);

-- Totaux par travailleur (jours, dû, payé, reste), calculés par la base
create or replace view public.totaux_travailleurs with (security_invoker = true) as
select t.id as travailleur_id, t.nom, t.salaire_journalier,
       coalesce(sum(case j.statut when 'complet' then 1 when 'demi' then 0.5 else 0 end), 0) as jours,
       coalesce(sum(case j.statut when 'complet' then 1 when 'demi' then 0.5 else 0 end * j.salaire_journalier), 0) as du,
       coalesce(sum(case when j.paye then case j.statut when 'complet' then 1 when 'demi' then 0.5 else 0 end * j.salaire_journalier else 0 end), 0) as paye
from public.travailleurs t
left join public.journees j on j.travailleur_id = t.id
group by t.id;

-- Sécurité : chacun ses lignes
alter table public.travailleurs enable row level security;
alter table public.journees     enable row level security;

drop policy if exists "travailleurs : les siens" on public.travailleurs;
create policy "travailleurs : les siens" on public.travailleurs
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "journees : les siennes" on public.journees;
create policy "journees : les siennes" on public.journees
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id
              and exists (select 1 from public.travailleurs t where t.id = travailleur_id and t.user_id = auth.uid()));

-- Projets Supabase récents : les tables ne sont pas ouvertes automatiquement
grant select, insert, update, delete on public.travailleurs, public.journees to authenticated;
grant select on public.totaux_travailleurs to authenticated;
