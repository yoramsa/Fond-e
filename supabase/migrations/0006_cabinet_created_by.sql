-- Corrige l'amorçage à la première connexion : juste après l'insertion de
-- son cabinet, l'utilisateur n'a pas encore de ligne dans cabinet_members,
-- donc current_cabinet_id() ne le laissait pas relire la ligne qu'il venait
-- de créer (RETURNING est soumis à la policy SELECT). On trace qui a créé
-- le cabinet et on l'autorise à le relire sur cette base.

alter table public.cabinets add column created_by uuid references auth.users (id);

drop policy cabinets_select on public.cabinets;

create policy cabinets_select on public.cabinets
  for select to authenticated
  using (
    id = public.current_cabinet_id()
    or created_by = auth.uid()
    or public.is_platform_admin()
  );
