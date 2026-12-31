-- 0028 : trois règles revérifiaient les droits à chaque ligne lue. Depuis le second code, cette vérification coûte plus cher :
-- le journal d'audit mettait près d'une seconde à s'ouvrir. Elle est faite une fois par lecture, comme partout ailleurs.
-- Les droits ne changent pas. Retour : supabase/retour/avant_0028.sql.
alter policy dossier_events_select on public.dossier_events using ((select public.is_platform_admin()));
alter policy signalements_envoi_select on public.signalements_envoi using ((select public.is_platform_admin()));
alter policy platform_admins_select on public.platform_admins
  using (user_id = (select auth.uid()) or (select public.is_platform_admin()));
