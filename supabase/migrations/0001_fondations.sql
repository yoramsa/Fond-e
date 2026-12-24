-- Fondations Légalgo : cabinets, dossiers, documents, journal d'audit, supervision.
-- Le moteur métier (src/lib/engine) reste indépendant de ce schéma : aucune étape ni
-- tâche prédéfinie n'est stockée ici, seulement des faits réels (dossier créé,
-- document déposé) à partir desquels l'état est dérivé.

create table public.cabinets (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.cabinet_members (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  user_id uuid not null unique references auth.users (id) on delete cascade,
  role text not null default 'admin' check (role in ('admin', 'agent')),
  created_at timestamptz not null default now()
);

create index cabinet_members_cabinet_id_idx on public.cabinet_members (cabinet_id);

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Registre des formalités : extensible en ajoutant une ligne, jamais une
-- migration de schéma, pour prendre en charge une nouvelle formalité.
create table public.formality_types (
  code text primary key,
  label text not null,
  created_at timestamptz not null default now()
);

insert into public.formality_types (code, label) values
  ('creation_sasu', 'Création de SASU');

create sequence public.dossier_ref_seq;

create table public.dossiers (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  formality_type text not null references public.formality_types (code),
  ref text not null unique,
  client_full_name text not null check (char_length(trim(client_full_name)) > 0),
  client_email text not null check (client_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  company_name text,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create index dossiers_cabinet_id_idx on public.dossiers (cabinet_id);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  storage_path text not null unique,
  original_filename text not null,
  content_type text,
  size_bytes bigint,
  uploaded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create index documents_dossier_id_idx on public.documents (dossier_id);
create index documents_cabinet_id_idx on public.documents (cabinet_id);

-- Journal d'audit métier + système, immuable (voir forbid_mutation plus bas).
create table public.dossier_events (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  dossier_id uuid references public.dossiers (id) on delete cascade,
  category text not null check (category in ('metier', 'systeme')),
  actor_type text not null check (actor_type in ('utilisateur', 'systeme')),
  actor_user_id uuid references auth.users (id),
  event_type text not null,
  message_human text not null,
  detail jsonb,
  created_at timestamptz not null default now()
);

create index dossier_events_cabinet_id_idx on public.dossier_events (cabinet_id, created_at desc);
create index dossier_events_dossier_id_idx on public.dossier_events (dossier_id, created_at desc);
