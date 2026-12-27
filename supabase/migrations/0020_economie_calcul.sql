-- 0020 : ne pas refaire un calcul dont on a déjà le résultat.

-- Le texte reconnu sur une image coûte plusieurs secondes de calcul. Il est gardé pour les relectures :
-- type corrigé par une personne, nouvelles règles, même fichier déposé deux fois dans un cabinet.
-- Personne ne le lit directement ; il disparaît avec son document.
create table interne.textes_lus (
  document_id uuid primary key references public.documents (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  -- Empreinte SHA-256 du contenu : deux fichiers ne sont « les mêmes » qu'à l'octet près.
  empreinte text not null check (empreinte ~ '^[0-9a-f]{64}$'),
  lecteur text not null check (length(lecteur) between 1 and 40),
  texte jsonb not null check (length(texte::text) < 2000000),
  lu_le timestamptz not null default now()
);
create index textes_lus_empreinte on interne.textes_lus (cabinet_id, empreinte);
alter table interne.textes_lus enable row level security;
revoke all on interne.textes_lus from public, anon, authenticated, service_role;

create function public.reprendre_texte(p_ordre text, p_signature text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'reprendre_texte');
  v_doc public.documents := interne.document_a_lire(v);
begin
  return (
    select t.texte from interne.textes_lus t
    where t.cabinet_id = v_doc.cabinet_id and t.empreinte = v ->> 'empreinte' and t.lecteur = v ->> 'lecteur'
    limit 1);
end;
$$;

create function public.garder_texte(p_ordre text, p_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'garder_texte');
  v_doc public.documents := interne.document_a_lire(v);
begin
  insert into interne.textes_lus (document_id, cabinet_id, empreinte, lecteur, texte)
  values (v_doc.id, v_doc.cabinet_id, v ->> 'empreinte', v ->> 'lecteur', v -> 'texte')
  on conflict (document_id) do update
    set empreinte = excluded.empreinte, lecteur = excluded.lecteur, texte = excluded.texte, lu_le = now();
end;
$$;

revoke execute on function public.reprendre_texte(text, text), public.garder_texte(text, text) from public;
grant execute on function public.reprendre_texte(text, text), public.garder_texte(text, text) to authenticated, anon;

-- `jour` était le jour du calcul : tous les dossiers étaient refaits chaque matin. C'est désormais le
-- prochain jour où le passage du temps, à lui seul, peut changer le résultat.
comment on column public.suivi_dossiers.jour is 'Jour à partir duquel le résumé est à recalculer même si aucun fait n''a changé.';
create index suivi_dossiers_a_revoir on public.suivi_dossiers (jour);
