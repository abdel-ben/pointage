-- À lancer UNE FOIS, après supabase.sql, si vous avez déjà des données dans l'ancienne table "pointage" (champ JSON).
-- Copie les personnes et les journées dans les nouvelles tables. L'ancienne table n'est pas modifiée.
do $$
declare
  r record; p jsonb; m record; correspondance jsonb; nouvel_id uuid;
begin
  if to_regclass('public.pointage') is null then
    raise notice 'Pas d''ancienne table pointage : rien à migrer.'; return;
  end if;
  for r in select user_id, data from public.pointage loop
    correspondance := '{}';
    for p in select * from jsonb_array_elements(coalesce(r.data->'people', '[]')) loop
      nouvel_id := gen_random_uuid();
      insert into public.travailleurs (id, user_id, nom, salaire_journalier)
      values (nouvel_id, r.user_id, p->>'name', coalesce((p->>'rate')::numeric, 0));
      correspondance := correspondance || jsonb_build_object(p->>'id', nouvel_id);
    end loop;
    for m in select key, value from jsonb_each(coalesce(r.data->'marks', '{}')) loop
      continue when not correspondance ? split_part(m.key, '|', 1);
      insert into public.journees (user_id, travailleur_id, jour, statut, paye, salaire_journalier)
      values (r.user_id,
              (correspondance->>split_part(m.key, '|', 1))::uuid,
              split_part(m.key, '|', 2)::date,
              case m.value->>'s' when 'F' then 'complet' when 'H' then 'demi' else 'absent' end,
              coalesce((m.value->>'paid')::boolean, false) and m.value->>'s' <> 'A',
              coalesce((m.value->>'rate')::numeric, 0))
      on conflict (travailleur_id, jour) do nothing;
    end loop;
  end loop;
end $$;

-- Vérifiez dans l'application que tout est là, puis seulement ensuite supprimez l'ancienne table :
-- drop table public.pointage;
