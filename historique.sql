-- Historique des actions (à coller dans Supabase > SQL Editor, puis "Run").
-- À lancer APRÈS supabase.sql. Peut être relancé sans risque.
--
-- Principe : la base écrit elle-même une ligne d'historique à chaque ajout, modification
-- ou suppression d'une personne ou d'un pointage (triggers). L'application ne fait que lire.
-- Personne (même pas l'application) ne peut modifier ou effacer l'historique : il n'y a
-- aucun droit d'écriture dessus, seulement la lecture de ses propres lignes.

create table if not exists public.historique (
  id              bigint generated always as identity primary key,
  user_id         uuid not null references auth.users (id) on delete cascade,
  quand           timestamptz not null default now(),
  objet           text not null check (objet in ('personne', 'pointage')),
  action          text not null check (action in ('ajout', 'modification', 'suppression')),
  travailleur_id  uuid,          -- pas de lien obligatoire : la ligne reste si la personne est supprimée
  travailleur_nom text,          -- nom au moment de l'action
  jour            date,          -- jour du pointage concerné (vide pour une personne)
  detail          text not null  -- phrase lisible, ex. « Journée → ½ journée »
);
create index if not exists historique_user_quand_idx on public.historique (user_id, quand desc);

-- Libellés lisibles
create or replace function public.libelle_statut(s text) returns text
language sql immutable set search_path = '' as $$
  select case s when 'complet' then 'Journée' when 'demi' then '½ journée' when 'absent' then 'Absent' else s end
$$;

-- ---------- Personnes ----------
create or replace function public.journal_travailleurs() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  changements text[] := '{}';
begin
  if tg_op = 'INSERT' then
    insert into public.historique (user_id, objet, action, travailleur_id, travailleur_nom, detail)
    values (new.user_id, 'personne', 'ajout', new.id, new.nom,
            'Ajout (' || trim_scale(new.salaire_journalier) || ' MAD / jour)');
    return new;

  elsif tg_op = 'UPDATE' then
    if new.nom is distinct from old.nom then
      changements := changements || ('nom « ' || old.nom || ' » → « ' || new.nom || ' »');
    end if;
    if new.salaire_journalier is distinct from old.salaire_journalier then
      changements := changements || ('salaire ' || trim_scale(old.salaire_journalier) || ' → ' || trim_scale(new.salaire_journalier) || ' MAD / jour');
    end if;
    if array_length(changements, 1) > 0 then   -- rien n'a changé : on n'écrit rien
      insert into public.historique (user_id, objet, action, travailleur_id, travailleur_nom, detail)
      values (new.user_id, 'personne', 'modification', new.id, new.nom, array_to_string(changements, ', '));
    end if;
    return new;

  else -- DELETE
    insert into public.historique (user_id, objet, action, travailleur_id, travailleur_nom, detail)
    values (old.user_id, 'personne', 'suppression', old.id, old.nom, 'Suppression de la personne et de ses pointages');
    return old;
  end if;
end $$;

drop trigger if exists journal on public.travailleurs;
create trigger journal after insert or update or delete on public.travailleurs
  for each row execute function public.journal_travailleurs();

-- ---------- Pointages ----------
create or replace function public.journal_journees() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  nom text;
  changements text[] := '{}';
begin
  if tg_op = 'DELETE' then
    select t.nom into nom from public.travailleurs t where t.id = old.travailleur_id;
    -- Personne déjà supprimée : ses pointages partent avec elle, une seule ligne suffit (voir plus haut)
    if nom is null then return old; end if;
    insert into public.historique (user_id, objet, action, travailleur_id, travailleur_nom, jour, detail)
    values (old.user_id, 'pointage', 'suppression', old.travailleur_id, nom, old.jour,
            'Pointage effacé (était ' || public.libelle_statut(old.statut) || case when old.paye then ', payé' else '' end || ')');
    return old;
  end if;

  select t.nom into nom from public.travailleurs t where t.id = new.travailleur_id;

  if tg_op = 'INSERT' then
    insert into public.historique (user_id, objet, action, travailleur_id, travailleur_nom, jour, detail)
    values (new.user_id, 'pointage', 'ajout', new.travailleur_id, nom, new.jour,
            public.libelle_statut(new.statut) || case when new.paye then ', payé' else '' end);
    return new;
  end if;

  -- UPDATE : on ne note que le statut et le paiement.
  -- (Le salaire du jour suit déjà la modification de la personne, notée à part.)
  if new.statut is distinct from old.statut then
    changements := changements || (public.libelle_statut(old.statut) || ' → ' || public.libelle_statut(new.statut));
  end if;
  if new.paye is distinct from old.paye then
    changements := changements || (case when new.paye then 'marqué payé' else 'marqué non payé' end);
  end if;
  if array_length(changements, 1) > 0 then
    insert into public.historique (user_id, objet, action, travailleur_id, travailleur_nom, jour, detail)
    values (new.user_id, 'pointage', 'modification', new.travailleur_id, nom, new.jour, array_to_string(changements, ', '));
  end if;
  return new;
end $$;

drop trigger if exists journal on public.journees;
create trigger journal after insert or update or delete on public.journees
  for each row execute function public.journal_journees();

-- Ces fonctions ne servent qu'aux triggers : personne ne peut les appeler directement.
revoke execute on function public.journal_travailleurs() from public, anon, authenticated;
revoke execute on function public.journal_journees()     from public, anon, authenticated;

-- ---------- Sécurité : lecture seule, chacun ses lignes ----------
alter table public.historique enable row level security;

drop policy if exists "historique : lecture des siennes" on public.historique;
create policy "historique : lecture des siennes" on public.historique
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.historique from anon, authenticated;
grant select on public.historique to authenticated;
