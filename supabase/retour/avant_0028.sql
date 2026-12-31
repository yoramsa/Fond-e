-- Retour de 0028 à l'état d'avant : les droits sont de nouveau vérifiés à chaque ligne. Sans effet sur ce que chacun peut lire.
begin;
alter policy dossier_events_select on public.dossier_events using (public.is_platform_admin());
alter policy signalements_envoi_select on public.signalements_envoi using (public.is_platform_admin());
alter policy platform_admins_select on public.platform_admins
  using (user_id = (select auth.uid()) or public.is_platform_admin());
commit;
