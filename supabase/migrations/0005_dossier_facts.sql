-- Légalgo B2B — Source de données unique (golden record)
--
-- Une ligne par champ métier d'un dossier (ex. "siege.adresse",
-- "capital.montant"), avec sa provenance et sa confiance. Les documents
-- générés (statuts, actes) et les contrôles du moteur de règles doivent
-- lire cette table, jamais directement un document importé.

create table public.dossier_facts (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.dossiers (id) on delete cascade,

  field_key text not null,
  raw_value text,
  normalized_value text,

  source_piece_id uuid references public.pieces (id) on delete set null,
  source_page integer check (source_page is null or source_page >= 1),

  confidence numeric(3, 2) check (confidence is null or (confidence >= 0 and confidence <= 1)),
  validation_status text not null default 'a_verifier' check (
    validation_status in ('a_verifier', 'valide', 'rejete')
  ),
  validated_by uuid references auth.users (id),
  validated_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (dossier_id, field_key)
);

comment on table public.dossier_facts is
  'Source de données unique du dossier (golden record). Une ligne par champ métier ; section 9 du cahier des charges.';
comment on column public.dossier_facts.field_key is
  'Clé pointée (ex. "societe.nom", "siege.adresse", "capital.montant", "capital.libere", "associe.0.identite"). Catalogue de clés : voir lib/facts/schema.ts.';
comment on column public.dossier_facts.confidence is
  'Niveau de confiance de l''extraction (0 à 1). NULL pour une valeur saisie directement par le cabinet (confiance implicite).';

create index dossier_facts_dossier_id_idx on public.dossier_facts (dossier_id);

create trigger dossier_facts_set_updated_at
  before update on public.dossier_facts
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- historique des modifications, append-only : toute écriture sur
-- dossier_facts (hors la toute première) doit être précédée d'une ligne
-- ici par le code applicatif (jamais modifié/supprimé ensuite).
-- ---------------------------------------------------------------------
create table public.dossier_fact_history (
  id bigint generated always as identity primary key,
  dossier_fact_id uuid not null references public.dossier_facts (id) on delete cascade,
  changed_by uuid references auth.users (id),
  previous_raw_value text,
  previous_normalized_value text,
  previous_validation_status text,
  reason text,
  created_at timestamptz not null default now()
);

create index dossier_fact_history_fact_id_idx on public.dossier_fact_history (dossier_fact_id);

create trigger dossier_fact_history_append_only
  before update or delete on public.dossier_fact_history
  for each row
  execute function public.forbid_mutation();

-- ---------------------------------------------------------------------
-- RLS : suit les droits du dossier parent (même pattern que associes/pieces)
-- ---------------------------------------------------------------------
alter table public.dossier_facts enable row level security;

create policy dossier_facts_client_select on public.dossier_facts
  for select to authenticated
  using (
    validation_status = 'valide'
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_facts.dossier_id and d.client_id = auth.uid()
    )
  );

create policy dossier_facts_cabinet_access on public.dossier_facts
  for all to authenticated
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_facts.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  )
  with check (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_facts.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

create policy dossier_facts_require_aal2_for_cabinet on public.dossier_facts
  as restrictive
  for all to authenticated
  using (not public.is_cabinet_member() or public.has_aal2());

alter table public.dossier_fact_history enable row level security;

create policy dossier_fact_history_cabinet_select on public.dossier_fact_history
  for select to authenticated
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossier_facts f
      join public.dossiers d on d.id = f.dossier_id
      where f.id = dossier_fact_history.dossier_fact_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

create policy dossier_fact_history_require_aal2 on public.dossier_fact_history
  as restrictive
  for select to authenticated
  using (public.has_aal2());

-- aucune politique insert pour authenticated : seule la clé de service
-- (côté serveur, qui contourne RLS) écrit l'historique, dans la même
-- transaction que la modification de dossier_facts.
