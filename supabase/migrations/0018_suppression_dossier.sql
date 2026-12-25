-- Supprimer un dossier sans toucher au journal.
--
-- Jusqu'ici, effacer un dossier effaçait ses événements en cascade : la protection du
-- journal refusait donc toute suppression. Désormais les événements survivent au dossier,
-- inchangés, et la suppression elle-même y est inscrite. Les protections contre la
-- modification, la suppression et le vidage du journal restent en place.

-- 1. L'événement garde l'identifiant du dossier, même quand celui-ci n'existe plus.
alter table public.dossier_events drop constraint dossier_events_dossier_id_fkey;
comment on column public.dossier_events.dossier_id is
  'Identifiant du dossier au moment des faits. Sans clé étrangère : le journal survit au dossier.';

-- La supervision affiche encore la formalité du dossier, s'il existe toujours. L'API retrouve
-- ce lien par cette fonction, avec les droits de la personne connectée.
create function public.dossiers(public.dossier_events)
returns setof public.dossiers
rows 1
language sql
stable
set search_path = ''
as $$
  select * from public.dossiers where id = $1.dossier_id;
$$;
revoke execute on function public.dossiers(public.dossier_events) from public, anon;
grant execute on function public.dossiers(public.dossier_events) to authenticated;

-- 2. Aucune suppression silencieuse.
create function interne.journal_suppression_dossier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_documents integer := (select count(*) from public.documents where dossier_id = old.id);
  v_demandes integer := (select count(*) from public.demandes where dossier_id = old.id);
begin
  perform interne.journaliser(
    old.cabinet_id, old.id, 'utilisateur', 'metier', 'dossier_supprime',
    'Dossier ' || old.ref || ' supprimé, avec ses documents, demandes et réponses.',
    jsonb_build_object('ref', old.ref, 'documents', v_documents, 'demandes', v_demandes)
  );
  return old;
end;
$$;
create trigger dossiers_journal_suppression
  before delete on public.dossiers
  for each row execute function interne.journal_suppression_dossier();

-- 3. Une réponse qui disparaît avec son dossier n'a été annulée par personne.
create or replace function interne.journal_verification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.verifications := case when tg_op = 'DELETE' then old else new end;
  v_genre text := split_part(v.cible, ':', 1);
  v_par text := interne.par(v.cabinet_id);
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.dossiers where id = v.dossier_id) then
    return null;
  end if;
  -- La valeur saisie n'est jamais recopiée ; seul un oui ou un non l'est.
  perform interne.journaliser(
    v.cabinet_id, v.dossier_id, 'utilisateur', 'metier',
    case when tg_op = 'DELETE' then 'verification_annulee' else 'verification_humaine' end,
    case
      when tg_op = 'DELETE' then 'Une réponse a été annulée ' || v_par || '.'
      when v_genre = 'champ' then 'Information renseignée ' || v_par || '.'
      when v_genre = 'signature' then 'Signature constatée ' || v_par || ' : ' || v.valeur || '.'
      when v_genre = 'condition' then 'Question tranchée ' || v_par || ' : ' || v.valeur || '.'
      else 'Point vérifié ' || v_par || '.'
    end,
    jsonb_build_object('document_id', v.document_id, 'cible', v.cible)
  );
  return null;
end;
$$;

-- 4. Les fichiers d'un dossier supprimé peuvent être retirés du stockage par l'équipe, y
--    compris ceux déposés par un client, qui n'ont pas de compte propriétaire.
create policy documents_storage_dossier_supprime on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'documents'
    and (select public.est_equipe())
    and not exists (select 1 from public.dossiers d where d.id::text = (storage.foldername(objects.name))[2])
    and not exists (select 1 from public.documents d where d.storage_path = objects.name)
  );
