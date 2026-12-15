-- Légalgo B2B — Moteur de règles juridiques
--
-- Catalogue indépendant de l'IA (section 10 du cahier des charges). Les
-- conditions ne sont pas des expressions SQL génériques interprétées en
-- base (risque d'erreur silencieuse) : chaque règle référence une
-- vérification nommée, implémentée en code et testée (lib/rules/checks.ts),
-- avec des paramètres en jsonb. La base ne fait que cataloguer et
-- stocker le résultat.
--
-- Liste non exhaustive, à faire valider juridiquement avant toute mise
-- en production réelle (rappelé dans CAHIER_DES_CHARGES.md et SECURITY.md).

create table public.legal_rules (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text not null,
  legal_reference text,
  version integer not null default 1,
  applies_to text[] not null default array['SASU'],
  severity text not null check (severity in ('bloquant', 'avertissement', 'recommandation')),
  check_key text not null,
  params jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  effective_date date not null default current_date,
  created_at timestamptz not null default now()
);

comment on table public.legal_rules is
  'Catalogue versionné des règles juridiques. check_key référence une fonction nommée dans lib/rules/checks.ts — jamais de SQL dynamique.';
comment on column public.legal_rules.applies_to is
  'Formes juridiques concernées (ex. {SASU}). Permet d''étendre à SAS/SARL/EURL/SCI sans changer le schéma.';

create index legal_rules_applies_to_idx on public.legal_rules using gin (applies_to);

insert into public.legal_rules (code, description, legal_reference, severity, check_key) values
  ('associe_unique', 'Présence d''un associé unique', 'Code de commerce — régime SASU (à valider juridiquement)', 'bloquant', 'associe_unique_count'),
  ('capital_minimum', 'Le capital social est d''au moins 1 €', 'Code de commerce — régime SASU (à valider juridiquement)', 'bloquant', 'capital_minimum'),
  ('liberation_capital', 'Au moins 50 % des apports en numéraire sont libérés à la constitution', 'Code de commerce — régime SASU, apports en numéraire (à valider juridiquement)', 'bloquant', 'liberation_capital_50'),
  ('coherence_capital_actions', 'Le capital social correspond exactement au nombre d''actions multiplié par leur valeur nominale', 'Cohérence arithmétique statutaire', 'bloquant', 'coherence_capital_actions'),
  ('president_designe', 'Un président est désigné', 'Code de commerce — régime SASU (à valider juridiquement)', 'bloquant', 'president_designe'),
  ('coherence_identites', 'Les identités déclarées correspondent entre les pièces fournies et le dossier', 'Contrôle de cohérence documentaire', 'avertissement', 'coherence_identites'),
  ('justificatif_domiciliation', 'Un justificatif de domiciliation du siège est fourni', 'Formalités de constitution (à valider juridiquement)', 'bloquant', 'justificatif_domiciliation'),
  ('justificatif_depot_capital', 'Un justificatif de dépôt du capital (attestation du dépositaire) est fourni', 'Formalités de constitution (à valider juridiquement)', 'bloquant', 'justificatif_depot_capital'),
  ('statuts_signes_avant_publication', 'Les statuts sont signés avant toute publication de l''annonce légale', 'Ordonnancement procédural (à valider juridiquement)', 'bloquant', 'statuts_signes_avant_publication'),
  ('attestation_parution_avant_depot', 'L''attestation de parution de l''annonce légale est obtenue avant le dépôt au greffe/Guichet unique', 'Ordonnancement procédural (à valider juridiquement)', 'bloquant', 'attestation_parution_avant_depot'),
  ('beneficiaire_effectif_disponible', 'Les informations du bénéficiaire effectif sont disponibles avant la déclaration associée', 'Obligation déclarative bénéficiaires effectifs (à valider juridiquement)', 'avertissement', 'beneficiaire_effectif_disponible');

-- ---------------------------------------------------------------------
-- résultat courant, par dossier et par règle (pas d'historique dédié :
-- chaque recalcul écrit aussi un workflow_event si le statut change,
-- qui lui sert d'historique append-only)
-- ---------------------------------------------------------------------
create table public.dossier_rule_results (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  legal_rule_id uuid not null references public.legal_rules (id),
  status text not null check (status in ('conforme', 'non_conforme', 'non_applicable')),
  message text,
  details jsonb not null default '{}'::jsonb,
  evaluated_at timestamptz not null default now(),
  unique (dossier_id, legal_rule_id)
);

create index dossier_rule_results_dossier_idx on public.dossier_rule_results (dossier_id);

alter table public.dossier_rule_results enable row level security;

create policy dossier_rule_results_client_select on public.dossier_rule_results
  for select to authenticated
  using (
    status = 'conforme'
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_rule_results.dossier_id and d.client_id = auth.uid()
    )
  );

create policy dossier_rule_results_cabinet_access on public.dossier_rule_results
  for all to authenticated
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_rule_results.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  )
  with check (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_rule_results.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

create policy dossier_rule_results_require_aal2 on public.dossier_rule_results
  as restrictive
  for all to authenticated
  using (not public.is_cabinet_member() or public.has_aal2());

alter table public.legal_rules enable row level security;

create policy legal_rules_select on public.legal_rules
  for select to authenticated using (public.is_cabinet_member());
-- catalogue en lecture seule pour les cabinets ; écriture réservée à la
-- clé de service (validation juridique avant toute mise à jour).
