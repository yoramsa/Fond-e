-- Bucket privé pour les documents déposés sur un dossier.
-- Convention de chemin : "<cabinet_id>/<dossier_id>/<uuid>-<nom_original>".

insert into storage.buckets (id, name, public)
values ('documents', 'documents', false);

create policy documents_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents'
    and (
      ((storage.foldername(name))[1])::uuid = public.current_cabinet_id()
      or public.is_platform_admin()
    )
  );

create policy documents_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and ((storage.foldername(name))[1])::uuid = public.current_cabinet_id()
  );
