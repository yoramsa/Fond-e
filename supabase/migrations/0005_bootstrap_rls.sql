-- Auto-amorçage du cabinet à la première connexion, sans clé de service :
-- un utilisateur authentifié peut créer SON cabinet et en devenir l'unique
-- membre admin, une seule fois (contrainte unique sur cabinet_members.user_id).

create policy cabinets_insert on public.cabinets
  for insert to authenticated
  with check (true);

create policy cabinet_members_insert on public.cabinet_members
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and role = 'admin'
    and not exists (select 1 from public.cabinet_members cm where cm.user_id = auth.uid())
    and exists (select 1 from public.cabinets c where c.id = cabinet_members.cabinet_id)
  );
