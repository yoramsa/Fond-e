-- Correction trouvée en testant la suite existante après la refonte B2B
-- (supabase/tests/0001_rls.test.sql, cas « un client ne peut pas modifier
-- le statut de son dossier ») : la politique dossiers_client_update_draft
-- autorise la mise à jour de n'importe quelle colonne tant que le dossier
-- est un brouillon (submitted_at is null) — RLS ne restreint pas par
-- colonne. Un client pouvait donc changer status, blocked,
-- missing_pieces, cabinet_id, client_id ou les champs de workflow par un
-- appel direct à l'API, même si l'interface ne le permet jamais.
--
-- Comportement légitime du client (src/app/questionnaire/actions.ts) :
-- met à jour client_email, forme, nature, societe_nom, siren, plan,
-- options, draft, puis submitted_at à la soumission. Jamais les colonnes
-- protégées ci-dessous.

create function public.forbid_client_protected_dossier_fields()
returns trigger
language plpgsql
as $$
begin
  -- Rôle de service (pas de JWT, auth.uid() est nul) ou membre du
  -- cabinet : déjà couverts par dossiers_cabinet_update, pas concernés.
  if auth.uid() is null or public.is_cabinet_member() then
    return new;
  end if;

  if new.status is distinct from old.status
    or new.blocked is distinct from old.blocked
    or new.missing_pieces is distinct from old.missing_pieces
    or new.cabinet_id is distinct from old.cabinet_id
    or new.client_id is distinct from old.client_id
    or new.ref is distinct from old.ref
    or new.workflow_mode is distinct from old.workflow_mode
    or new.workflow_definition_id is distinct from old.workflow_definition_id
  then
    raise exception 'Un client ne peut pas modifier ce champ de son dossier';
  end if;

  return new;
end;
$$;

create trigger dossiers_forbid_client_protected_fields
  before update on public.dossiers
  for each row
  execute function public.forbid_client_protected_dossier_fields();
