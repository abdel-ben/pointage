-- À coller dans Supabase > SQL Editor, puis "Run".
-- Une ligne par utilisateur ; chacun ne voit et ne modifie que la sienne.
create table if not exists public.pointage (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  data jsonb not null default '{"people":[],"marks":{}}',
  updated_at timestamptz not null default now()
);

alter table public.pointage enable row level security;

create policy "lire ses données" on public.pointage
  for select to authenticated using (auth.uid() = user_id);
create policy "créer ses données" on public.pointage
  for insert to authenticated with check (auth.uid() = user_id);
create policy "modifier ses données" on public.pointage
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Droits d'accès pour les utilisateurs connectés (les règles ci-dessus limitent chacun à sa propre ligne).
-- Nécessaire sur les projets Supabase récents, qui n'ouvrent plus les tables automatiquement.
grant select, insert, update on public.pointage to authenticated;
