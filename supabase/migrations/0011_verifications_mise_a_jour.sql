-- Répondre deux fois au même point met la réponse à jour. La ligne modifiée doit
-- satisfaire aux mêmes appartenances qu'une nouvelle.
grant update on public.verifications to authenticated;

drop policy verifications_update on public.verifications;
create policy verifications_update on public.verifications
  for update to authenticated
  using (cabinet_id = public.current_cabinet_id())
  with check (
    cabinet_id = public.current_cabinet_id()
    and created_by = (select auth.uid())
    and exists (
      select 1 from public.dossiers d
      where d.id = verifications.dossier_id and d.cabinet_id = verifications.cabinet_id
    )
    and (document_id is null or exists (
      select 1 from public.documents doc
      where doc.id = verifications.document_id and doc.dossier_id = verifications.dossier_id
    ))
  );
