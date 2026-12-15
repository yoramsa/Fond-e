-- Légalgo B2B — importation de dossier par le cabinet (section 8/9)
--
-- Jusqu'ici, seul le client pouvait créer un dossier (parcours
-- questionnaire B2C, migrations 0001/0002/0004). La refonte B2B introduit
-- un second parcours : le cabinet importe lui-même un dossier pour un
-- client (le client n'a pas forcément encore de session). Il manquait
-- donc une politique d'insertion pour le rôle cabinet — sans elle,
-- l'import échouait silencieusement sous RLS.

create policy dossiers_cabinet_insert on public.dossiers
  for insert to authenticated
  with check (public.is_cabinet_member() and cabinet_id = public.current_cabinet_id());
