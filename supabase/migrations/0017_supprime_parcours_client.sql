-- Légalgo est un outil réservé aux cabinets : plus aucun accès côté client.
drop policy if exists dossiers_client_select on public.dossiers;
drop policy if exists dossiers_client_insert on public.dossiers;
drop policy if exists dossiers_client_update_draft on public.dossiers;
drop policy if exists associes_client_access on public.associes;
drop policy if exists pieces_client_select on public.pieces;
drop policy if exists pieces_client_insert on public.pieces;
drop policy if exists pieces_client_update on public.pieces;
drop policy if exists pieces_bucket_client_select on storage.objects;
drop policy if exists pieces_bucket_client_insert on storage.objects;
drop policy if exists messages_client_select on public.messages;
drop policy if exists messages_client_insert on public.messages;
drop policy if exists dossier_log_client_select on public.dossier_log;
drop policy if exists dossier_facts_client_select on public.dossier_facts;
drop policy if exists dossier_rule_results_client_select on public.dossier_rule_results;
drop policy if exists dossier_workflow_steps_client_select on public.dossier_workflow_steps;

drop trigger if exists dossiers_forbid_client_protected_fields on public.dossiers;
drop function if exists public.forbid_client_protected_dossier_fields();

-- L'import ne crée plus de compte pour le client : seul son e-mail est conservé.
alter table public.dossiers alter column client_id drop not null;
