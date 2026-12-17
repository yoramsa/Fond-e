-- Le cabinet importe les pièces au nom de ses clients : il lui faut le droit
-- d'écrire dans le bucket "pieces", limité aux dossiers de son propre cabinet
-- (chemin {cabinet_id}/{dossier_id}/{piece_id}/{fichier}). La double
-- authentification reste exigée par pieces_bucket_require_aal2_for_cabinet.
create policy pieces_bucket_cabinet_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pieces'
    and public.is_cabinet_member()
    and (storage.foldername(objects.name))[1] = public.current_cabinet_id()::text
    and exists (
      select 1 from public.dossiers d
      where d.id::text = (storage.foldername(objects.name))[2]
        and d.cabinet_id = public.current_cabinet_id()
    )
  );
