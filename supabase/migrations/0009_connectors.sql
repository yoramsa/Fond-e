-- Légalgo B2B — Connecteurs externes (simulés cette phase)
--
-- section 17 : interfaces modulaires, gestion des erreurs, idempotence,
-- prévention des doubles dépôts/paiements. Chaque appel "externe" est
-- enregistré ici ; simulated=true tant qu'aucun fournisseur réel n'est
-- branché (aucun appel réseau réel n'est fait par le code applicatif
-- de cette phase, voir lib/connectors/).

create table public.connector_calls (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references public.cabinets (id),
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  connector text not null check (
    connector in ('inpi_guichet_unique', 'signature_electronique', 'annonce_legale', 'banque', 'facturation')
  ),
  idempotency_key text not null,
  simulated boolean not null default true,
  status text not null default 'en_attente' check (status in ('en_attente', 'en_cours', 'succes', 'echec')),
  request_summary text,
  response_summary text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (cabinet_id, connector, idempotency_key)
);

comment on table public.connector_calls is
  'Un appel = une action engageante potentielle (dépôt, signature, paiement). La contrainte unique (cabinet_id, connector, idempotency_key) empêche un double dépôt/paiement même en cas de double clic ou de réessai réseau.';
comment on column public.connector_calls.request_summary is
  'Résumé non sensible de la requête (jamais de pièce d''identité ni de contenu de document, voir SECURITY.md).';

create index connector_calls_dossier_idx on public.connector_calls (dossier_id);

-- cabinet_id doit toujours correspondre au cabinet du dossier référencé
-- (évite qu'un appel soit rattaché par erreur à un autre tenant).
create function public.check_connector_call_cabinet()
returns trigger
language plpgsql
as $$
begin
  if new.cabinet_id is distinct from (select cabinet_id from public.dossiers where id = new.dossier_id) then
    raise exception 'cabinet_id ne correspond pas au dossier référencé';
  end if;
  return new;
end;
$$;

create trigger connector_calls_check_cabinet
  before insert or update on public.connector_calls
  for each row
  execute function public.check_connector_call_cabinet();

alter table public.connector_calls enable row level security;

create policy connector_calls_cabinet_access on public.connector_calls
  for all to authenticated
  using (public.is_cabinet_member() and cabinet_id = public.current_cabinet_id())
  with check (public.is_cabinet_member() and cabinet_id = public.current_cabinet_id());

create policy connector_calls_require_aal2 on public.connector_calls
  as restrictive
  for all to authenticated
  using (public.has_aal2());
