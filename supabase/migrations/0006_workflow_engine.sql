-- Légalgo B2B — Moteur de workflow persistant
--
-- Le modèle (définitions, versionné, catalogue partagé) est séparé de
-- l'instance (par dossier). Rien n'est représenté uniquement en mémoire
-- applicative : une tâche interrompue reprend à la prochaine
-- réconciliation (voir lib/workflow/engine.ts), jamais perdue.

-- ---------------------------------------------------------------------
-- catalogue : définitions versionnées
-- ---------------------------------------------------------------------
create table public.workflow_definitions (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  version integer not null default 1,
  title text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (code, version)
);

comment on table public.workflow_definitions is
  'Catalogue versionné des workflows (ex. code="creation_sasu"). Une seule version active par code à la fois, imposée par workflow_definitions_one_active_idx.';

create unique index workflow_definitions_one_active_idx
  on public.workflow_definitions (code)
  where active;

create table public.workflow_step_definitions (
  id uuid primary key default gen_random_uuid(),
  workflow_definition_id uuid not null references public.workflow_definitions (id) on delete cascade,
  code text not null,
  position smallint not null,
  title text not null,
  entry_condition text,
  exit_condition text,
  unique (workflow_definition_id, code)
);

comment on column public.workflow_step_definitions.entry_condition is
  'Condition d''entrée en langage libre pour cette phase (lue par le comptable) ; évaluation automatique faite en code (lib/workflow/engine.ts) par étape, pas par une expression générique interprétée en base.';

create index workflow_step_definitions_wfd_idx
  on public.workflow_step_definitions (workflow_definition_id, position);

create table public.workflow_task_definitions (
  id uuid primary key default gen_random_uuid(),
  workflow_step_definition_id uuid not null references public.workflow_step_definitions (id) on delete cascade,
  code text not null,
  position smallint not null,
  title text not null,
  kind text not null check (kind in ('auto', 'validation_humaine', 'attente_externe')),
  depends_on text[] not null default '{}',
  connector text,
  unique (workflow_step_definition_id, code)
);

comment on column public.workflow_task_definitions.depends_on is
  'Codes de tâches (uniques dans tout le workflow) devant être "terminee" avant que celle-ci puisse démarrer.';
comment on column public.workflow_task_definitions.connector is
  'Nom du connecteur simulé utilisé par cette tâche le cas échéant (ex. "annonce_legale", "signature", "inpi", "banque", "facturation"). NULL si la tâche n''appelle aucun connecteur.';

create index workflow_task_definitions_step_idx
  on public.workflow_task_definitions (workflow_step_definition_id, position);

-- ---------------------------------------------------------------------
-- instance par dossier
-- ---------------------------------------------------------------------
alter table public.dossiers
  add column workflow_definition_id uuid references public.workflow_definitions (id),
  add column workflow_mode text not null default 'assiste' check (workflow_mode in ('assiste', 'autonome'));

comment on column public.dossiers.workflow_mode is
  'assiste : le comptable déclenche chaque tâche automatique. autonome : le moteur avance seul jusqu''à une validation humaine ou une dépendance externe.';

create table public.dossier_workflow_steps (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  workflow_step_definition_id uuid not null references public.workflow_step_definitions (id),
  status text not null default 'a_faire' check (status in ('a_faire', 'en_cours', 'bloquee', 'terminee')),
  visible_to_client boolean not null default true,
  started_at timestamptz,
  completed_at timestamptz,
  unique (dossier_id, workflow_step_definition_id)
);

create index dossier_workflow_steps_dossier_idx on public.dossier_workflow_steps (dossier_id);

create table public.dossier_tasks (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  dossier_workflow_step_id uuid not null references public.dossier_workflow_steps (id) on delete cascade,
  workflow_task_definition_id uuid not null references public.workflow_task_definitions (id),
  status text not null default 'a_faire' check (status in ('a_faire', 'en_cours', 'bloquee', 'terminee', 'echec')),
  started_at timestamptz,
  completed_at timestamptz,
  last_error text,
  unique (dossier_id, workflow_task_definition_id)
);

create index dossier_tasks_dossier_idx on public.dossier_tasks (dossier_id);
create index dossier_tasks_step_idx on public.dossier_tasks (dossier_workflow_step_id);

-- ---------------------------------------------------------------------
-- événements persistants, append-only : la source de vérité du "pilote
-- automatique" (section 12). Jamais de pourcentage simulé : chaque
-- changement d'état réel écrit ici une ligne, horodatée.
-- ---------------------------------------------------------------------
create table public.workflow_events (
  id bigint generated always as identity primary key,
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  dossier_task_id uuid references public.dossier_tasks (id) on delete set null,
  task_code text not null,
  from_status text,
  to_status text not null,
  actor text not null check (actor in ('system', 'user', 'client', 'connector')),
  actor_id uuid references auth.users (id),
  detail text,
  created_at timestamptz not null default now()
);

create index workflow_events_dossier_idx on public.workflow_events (dossier_id, created_at);

create trigger workflow_events_append_only
  before update or delete on public.workflow_events
  for each row
  execute function public.forbid_mutation();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.workflow_definitions enable row level security;
alter table public.workflow_step_definitions enable row level security;
alter table public.workflow_task_definitions enable row level security;

create policy workflow_catalog_select on public.workflow_definitions
  for select to authenticated using (public.is_cabinet_member());
create policy workflow_step_catalog_select on public.workflow_step_definitions
  for select to authenticated using (public.is_cabinet_member());
create policy workflow_task_catalog_select on public.workflow_task_definitions
  for select to authenticated using (public.is_cabinet_member());
-- catalogue en lecture seule pour les cabinets ; écriture réservée à la
-- clé de service (migrations de contenu / back-office plateforme, hors
-- périmètre de cette phase).

alter table public.dossier_workflow_steps enable row level security;

create policy dossier_workflow_steps_client_select on public.dossier_workflow_steps
  for select to authenticated
  using (
    visible_to_client
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_workflow_steps.dossier_id and d.client_id = auth.uid()
    )
  );

create policy dossier_workflow_steps_cabinet_access on public.dossier_workflow_steps
  for all to authenticated
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_workflow_steps.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  )
  with check (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_workflow_steps.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

create policy dossier_workflow_steps_require_aal2 on public.dossier_workflow_steps
  as restrictive
  for all to authenticated
  using (not public.is_cabinet_member() or public.has_aal2());

alter table public.dossier_tasks enable row level security;

create policy dossier_tasks_cabinet_access on public.dossier_tasks
  for all to authenticated
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_tasks.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  )
  with check (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_tasks.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

create policy dossier_tasks_require_aal2 on public.dossier_tasks
  as restrictive
  for all to authenticated
  using (public.has_aal2());

alter table public.workflow_events enable row level security;

create policy workflow_events_cabinet_select on public.workflow_events
  for select to authenticated
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = workflow_events.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

create policy workflow_events_require_aal2 on public.workflow_events
  as restrictive
  for select to authenticated
  using (public.has_aal2());

-- aucune politique insert/update/delete pour authenticated sur
-- workflow_events : seule la clé de service écrit (append-only, via le
-- moteur côté serveur), cohérent avec dossier_log / piece_access_log.
