-- Moindre privilège : l'API n'a plus que les droits dont l'application se sert.
-- Jusqu'ici, seules les politiques RLS arrêtaient un appel non prévu ; les droits
-- accordés par défaut par Supabase étaient beaucoup plus larges (vidage compris).

-- 1. Tables et séquence : rien sans connexion, le strict nécessaire avec.
revoke all on
  public.cabinets, public.cabinet_members, public.platform_admins, public.formality_types,
  public.dossiers, public.documents, public.dossier_events, public.document_analyses,
  public.verifications
from anon, authenticated;
revoke all on sequence public.dossier_ref_seq from anon, authenticated;

grant select on
  public.cabinets, public.cabinet_members, public.platform_admins, public.formality_types,
  public.dossiers, public.documents, public.dossier_events, public.document_analyses,
  public.verifications
to authenticated;

-- Colonne par colonne : référence, dates et identifiants du journal viennent de la base.
grant insert (id, cabinet_id, formality_type, client_full_name, client_email, company_name, created_by)
  on public.dossiers to authenticated;
grant insert (dossier_id, cabinet_id, storage_path, original_filename, content_type, size_bytes, uploaded_by)
  on public.documents to authenticated;
grant update (manual_type) on public.documents to authenticated;
grant insert (cabinet_id, dossier_id, category, actor_type, actor_user_id, event_type, message_human, detail)
  on public.dossier_events to authenticated;
grant insert, update, delete on public.verifications to authenticated;
grant usage on sequence public.dossier_ref_seq to authenticated;

-- 2. Fonctions internes : plus appelables sans connexion.
revoke execute on function public.forbid_mutation() from public, anon, authenticated;
revoke execute on function public.generate_dossier_ref() from public, anon;
grant execute on function public.generate_dossier_ref() to authenticated;

-- 3. Ce qui sera créé plus tard naît fermé : chaque migration dit qui y accède.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

-- 4. Journal : la protection couvrait modification et suppression, pas le vidage de la table.
create trigger dossier_events_no_truncate
  before truncate on public.dossier_events
  for each statement execute function public.forbid_mutation();

-- 5. Stockage : seuls les formats acceptés par l'application sont conservés.
update storage.buckets
set allowed_mime_types = array[
  'application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]
where id = 'documents';

-- 6. Identité évaluée une fois par requête au lieu d'une fois par ligne.
alter policy platform_admins_select on public.platform_admins
  using (user_id = (select auth.uid()) or public.is_platform_admin());
alter policy dossiers_insert on public.dossiers
  with check (
    cabinet_id = public.current_cabinet_id()
    and public.is_cabinet_member(cabinet_id)
    and created_by = (select auth.uid())
  );
alter policy documents_insert on public.documents
  with check (
    cabinet_id = public.current_cabinet_id()
    and uploaded_by = (select auth.uid())
    and split_part(storage_path, '/', 1) = cabinet_id::text
    and split_part(storage_path, '/', 2) = dossier_id::text
    and exists (
      select 1 from public.dossiers d
      where d.id = documents.dossier_id and d.cabinet_id = documents.cabinet_id
    )
  );
alter policy dossier_events_insert on public.dossier_events
  with check (
    cabinet_id = public.current_cabinet_id()
    and actor_type = 'utilisateur'
    and actor_user_id = (select auth.uid())
    and (
      dossier_id is null
      or exists (
        select 1 from public.dossiers d
        where d.id = dossier_events.dossier_id and d.cabinet_id = dossier_events.cabinet_id
      )
    )
  );

-- 7. Index des clés étrangères qui n'en avaient pas.
create index cabinets_created_by_idx on public.cabinets (created_by);
create index documents_uploaded_by_idx on public.documents (uploaded_by);
create index dossier_events_actor_user_id_idx on public.dossier_events (actor_user_id);
create index dossiers_created_by_idx on public.dossiers (created_by);
create index dossiers_formality_type_idx on public.dossiers (formality_type);
