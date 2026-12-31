-- Retour de 0027 à l'état d'avant : le mot de passe suffit de nouveau à l'équipe et à l'administration.
-- À lancer seulement si la version précédente de l'application est remise en ligne.
-- Les téléphones déjà installés restent enregistrés, sans effet sur la connexion. Mais Supabase refusera à ces comptes de changer
-- de mot de passe sans leur code, que l'ancien site ne sait pas demander : retirer alors le téléphone dans Supabase
-- (Authentication, Users, la personne, « Remove MFA factors »).
begin;
drop function public.debloquer_second_facteur(uuid);
drop function public.comptes_internes();
drop function public.second_facteur_requis();
CREATE OR REPLACE FUNCTION public.est_equipe()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.equipe_legalgo where user_id = auth.uid() and actif);
$function$
;
CREATE OR REPLACE FUNCTION public.is_platform_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$function$
;
CREATE OR REPLACE FUNCTION public.current_cabinet_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select cabinet_id from public.cabinet_members where user_id = auth.uid() and actif limit 1;
$function$
;
CREATE OR REPLACE FUNCTION public.is_cabinet_member(target_cabinet_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.cabinet_members where user_id = auth.uid() and cabinet_id = target_cabinet_id and actif);
$function$
;
CREATE OR REPLACE FUNCTION public.est_responsable_cabinet()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.cabinet_members where user_id = auth.uid() and role = 'admin' and actif);
$function$
;
drop function interne.second_facteur();
drop function interne.est_interne();
commit;
