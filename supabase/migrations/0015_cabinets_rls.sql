-- Légalgo B2B — correctif de sécurité : RLS manquante sur public.cabinets
--
-- Aucune des migrations 0001-0014 n'activait Row Level Security sur
-- cabinets elle-même (seules les tables qui la référencent, comme
-- dossiers/cabinet_members, étaient scopées). N'importe quel utilisateur
-- authentifié — voire le rôle anon selon la configuration de
-- l'API — pouvait donc lire/modifier tous les cabinets. Trouvé via
-- l'advisor de sécurité Supabase en déployant ce projet.
--
-- src/app/cabinet/page.tsx fait une jointure PostgREST
-- cabinet_members(..., cabinets(name)) avec le client de session
-- (authenticated) : il faut donc une politique de lecture, pas
-- seulement activer RLS, sous peine de casser l'affichage du nom du
-- cabinet dans le tableau de bord.

alter table public.cabinets enable row level security;

create policy cabinets_member_select on public.cabinets
  for select to authenticated
  using (public.is_cabinet_member() and id = public.current_cabinet_id());

create policy cabinets_require_aal2 on public.cabinets
  as restrictive
  for select to authenticated
  using (public.has_aal2());

-- aucune politique insert/update/delete pour authenticated : la création
-- d'un cabinet reste réservée à la clé de service
-- (scripts/seed-cabinet-admin.mjs), comme c'est déjà le cas en pratique.
