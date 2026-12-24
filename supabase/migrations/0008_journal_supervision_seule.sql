-- Les journaux sont réservés à la supervision : un cabinet continue d'y écrire
-- à travers ses actions, mais ne peut plus les lire, même en appelant l'API.
drop policy dossier_events_select on public.dossier_events;
create policy dossier_events_select on public.dossier_events
  for select to authenticated
  using (public.is_platform_admin());
