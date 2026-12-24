-- RLS : cloisonnement strict par cabinet, lecture transverse pour les
-- platform_admins (console de supervision). Aucune politique update/delete
-- côté client : phase 1 n'édite ni ne supprime rien (écritures via actions
-- serveur + client admin quand nécessaire).

alter table public.cabinets enable row level security;
alter table public.cabinet_members enable row level security;
alter table public.platform_admins enable row level security;
alter table public.formality_types enable row level security;
alter table public.dossiers enable row level security;
alter table public.documents enable row level security;
alter table public.dossier_events enable row level security;

create policy cabinets_select on public.cabinets
  for select to authenticated
  using (id = public.current_cabinet_id() or public.is_platform_admin());

create policy cabinet_members_select on public.cabinet_members
  for select to authenticated
  using (cabinet_id = public.current_cabinet_id() or public.is_platform_admin());

create policy platform_admins_select on public.platform_admins
  for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin());

create policy formality_types_select on public.formality_types
  for select to authenticated
  using (true);

create policy dossiers_select on public.dossiers
  for select to authenticated
  using (
    (cabinet_id = public.current_cabinet_id() and public.is_cabinet_member(cabinet_id))
    or public.is_platform_admin()
  );

create policy dossiers_insert on public.dossiers
  for insert to authenticated
  with check (
    cabinet_id = public.current_cabinet_id()
    and public.is_cabinet_member(cabinet_id)
    and created_by = auth.uid()
  );

create policy documents_select on public.documents
  for select to authenticated
  using (
    (cabinet_id = public.current_cabinet_id() and public.is_cabinet_member(cabinet_id))
    or public.is_platform_admin()
  );

create policy documents_insert on public.documents
  for insert to authenticated
  with check (
    cabinet_id = public.current_cabinet_id()
    and public.is_cabinet_member(cabinet_id)
    and uploaded_by = auth.uid()
    and exists (
      select 1 from public.dossiers d
      where d.id = documents.dossier_id and d.cabinet_id = documents.cabinet_id
    )
  );

create policy dossier_events_select on public.dossier_events
  for select to authenticated
  using (
    (cabinet_id = public.current_cabinet_id() and public.is_cabinet_member(cabinet_id))
    or public.is_platform_admin()
  );

create policy dossier_events_insert on public.dossier_events
  for insert to authenticated
  with check (
    cabinet_id = public.current_cabinet_id() and public.is_cabinet_member(cabinet_id)
  );
