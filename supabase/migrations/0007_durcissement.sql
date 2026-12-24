-- 1. Amorçage atomique du cabinet. Remplace les INSERT directs depuis le client :
--    plus personne ne peut écrire dans cabinets ou cabinet_members via l'API.
drop policy cabinets_insert on public.cabinets;
drop policy cabinet_members_insert on public.cabinet_members;
drop policy cabinets_select on public.cabinets;

create policy cabinets_select on public.cabinets
  for select to authenticated
  using (id = public.current_cabinet_id() or public.is_platform_admin());

create function public.bootstrap_cabinet(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_name text := coalesce(nullif(trim(p_name), ''), 'Mon cabinet');
  v_cabinet uuid;
begin
  if v_user is null then
    raise exception 'Authentification requise.' using errcode = '42501';
  end if;

  -- Sérialise les appels simultanés d'un même utilisateur (deux onglets).
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  select cabinet_id into v_cabinet from public.cabinet_members where user_id = v_user;
  if v_cabinet is not null then
    return v_cabinet;
  end if;

  insert into public.cabinets (name, created_by) values (left(v_name, 200), v_user)
  returning id into v_cabinet;
  insert into public.cabinet_members (cabinet_id, user_id, role) values (v_cabinet, v_user, 'admin');
  insert into public.dossier_events
    (cabinet_id, category, actor_type, actor_user_id, event_type, message_human, detail)
  values
    (v_cabinet, 'systeme', 'utilisateur', v_user, 'cabinet_cree',
     'Le cabinet « ' || left(v_name, 200) || ' » a été créé.',
     jsonb_build_object('cabinet_id', v_cabinet));
  return v_cabinet;
end;
$$;

revoke execute on function public.bootstrap_cabinet(text) from public, anon;
grant execute on function public.bootstrap_cabinet(text) to authenticated;

-- 2. Fonctions d'aide : inaccessibles sans connexion, search_path figé.
revoke execute on function public.current_cabinet_id() from public, anon;
revoke execute on function public.is_cabinet_member(uuid) from public, anon;
revoke execute on function public.is_platform_admin() from public, anon;
grant execute on function public.current_cabinet_id() to authenticated;
grant execute on function public.is_cabinet_member(uuid) to authenticated;
grant execute on function public.is_platform_admin() to authenticated;
alter function public.generate_dossier_ref() set search_path = '';
alter function public.forbid_mutation() set search_path = '';

-- 3. Journal : impossible d'écrire au nom d'un autre ou sur le dossier d'un autre cabinet.
drop policy dossier_events_insert on public.dossier_events;
create policy dossier_events_insert on public.dossier_events
  for insert to authenticated
  with check (
    cabinet_id = public.current_cabinet_id()
    and actor_type = 'utilisateur'
    and actor_user_id = auth.uid()
    and (
      dossier_id is null
      or exists (
        select 1 from public.dossiers d
        where d.id = dossier_events.dossier_id and d.cabinet_id = dossier_events.cabinet_id
      )
    )
  );

-- 4. Documents : le chemin doit correspondre au cabinet et au dossier déclarés.
drop policy documents_insert on public.documents;
create policy documents_insert on public.documents
  for insert to authenticated
  with check (
    cabinet_id = public.current_cabinet_id()
    and uploaded_by = auth.uid()
    and split_part(storage_path, '/', 1) = cabinet_id::text
    and split_part(storage_path, '/', 2) = dossier_id::text
    and exists (
      select 1 from public.dossiers d
      where d.id = documents.dossier_id and d.cabinet_id = documents.cabinet_id
    )
  );

-- 5. Stockage : envoi direct depuis le navigateur, borné à 20 Mo et à un dossier du cabinet.
update storage.buckets set file_size_limit = 20971520 where id = 'documents';

drop policy documents_storage_insert on storage.objects;
create policy documents_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = public.current_cabinet_id()::text
    and exists (
      select 1 from public.dossiers d
      where d.id::text = (storage.foldername(objects.name))[2]
        and d.cabinet_id = public.current_cabinet_id()
    )
  );

-- Seul un fichier non enregistré peut être supprimé, par la personne qui l'a envoyé.
create policy documents_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'documents'
    and owner_id = auth.uid()::text
    and (storage.foldername(name))[1] = public.current_cabinet_id()::text
    and not exists (select 1 from public.documents d where d.storage_path = objects.name)
  );
