-- Légalgo B2B — Importation intelligente des dossiers (section 8)
--
-- Étend "pieces" (déjà en place, RLS déjà scopée par dossier/cabinet)
-- plutôt que de créer une table séparée : un document importé devient
-- une pièce dès son dépôt, classifiée ensuite. Ajoute le suivi des
-- imports par lot et l'extraction de texte.

alter table public.pieces drop constraint pieces_status_check;
alter table public.pieces add constraint pieces_status_check
  check (status in ('manquante', 'a_classer', 'recue', 'a_remplacer', 'quarantaine', 'doublon'));

comment on column public.pieces.status is
  'manquante : demandée, non reçue. a_classer : importée, classification en cours. recue : classifiée et valide. a_remplacer : illisible ou invalide. quarantaine : type réel suspect, jamais traitée. doublon : même contenu qu''une autre pièce (voir duplicate_of_piece_id).';

alter table public.pieces
  add column sha256 text,
  add column detected_content_type text,
  add column classification_confidence numeric(3, 2) check (classification_confidence is null or (classification_confidence >= 0 and classification_confidence <= 1)),
  add column ocr_requis boolean not null default false,
  add column quarantine_reason text,
  add column duplicate_of_piece_id uuid references public.pieces (id),
  add column import_batch_id uuid;

comment on column public.pieces.sha256 is
  'Empreinte du contenu, pour la détection de doublons indépendamment du nom de fichier.';
comment on column public.pieces.detected_content_type is
  'Type réel détecté par signature binaire (magic bytes), pas seulement le Content-Type déclaré par le navigateur.';
comment on column public.pieces.ocr_requis is
  'Vrai pour une image dont le texte n''a pas pu être extrait automatiquement cette phase (aucun moteur OCR branché, voir ROADMAP.md).';

create index pieces_sha256_idx on public.pieces (sha256) where sha256 is not null;

-- ---------------------------------------------------------------------
-- import_batches : un dépôt (glisser-déposer ou archive extraite)
-- ---------------------------------------------------------------------
create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  created_by uuid not null references auth.users (id),
  source text not null check (source in ('upload_direct', 'zip_extrait')),
  original_filename_zip text,
  files_total integer not null default 0,
  files_quarantined integer not null default 0,
  files_duplicate integer not null default 0,
  status text not null default 'en_cours' check (status in ('en_cours', 'termine', 'echec')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index import_batches_dossier_idx on public.import_batches (dossier_id);

alter table public.pieces
  add constraint pieces_import_batch_id_fkey
  foreign key (import_batch_id) references public.import_batches (id) on delete set null;

-- ---------------------------------------------------------------------
-- document_text_extracts : texte extrait d'une pièce (pour classification
-- et extraction de champs). Un seul extrait par pièce.
-- ---------------------------------------------------------------------
create table public.document_text_extracts (
  piece_id uuid primary key references public.pieces (id) on delete cascade,
  extracted_text text,
  extraction_method text not null check (extraction_method in ('texte_natif', 'ocr_non_disponible')),
  created_at timestamptz not null default now()
);

comment on table public.document_text_extracts is
  'Texte extrait pour classification/extraction de champs. extraction_method="ocr_non_disponible" documente explicitement une image non traitée cette phase, plutôt que de simuler un résultat.';

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.import_batches enable row level security;

create policy import_batches_cabinet_access on public.import_batches
  for all to authenticated
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = import_batches.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  )
  with check (
    public.is_cabinet_member()
    and created_by = auth.uid()
    and exists (
      select 1 from public.dossiers d
      where d.id = import_batches.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

create policy import_batches_require_aal2 on public.import_batches
  as restrictive
  for all to authenticated
  using (public.has_aal2());

alter table public.document_text_extracts enable row level security;

create policy document_text_extracts_cabinet_access on public.document_text_extracts
  for all to authenticated
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.pieces p
      join public.dossiers d on d.id = p.dossier_id
      where p.id = document_text_extracts.piece_id and d.cabinet_id = public.current_cabinet_id()
    )
  )
  with check (
    public.is_cabinet_member()
    and exists (
      select 1 from public.pieces p
      join public.dossiers d on d.id = p.dossier_id
      where p.id = document_text_extracts.piece_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

create policy document_text_extracts_require_aal2 on public.document_text_extracts
  as restrictive
  for all to authenticated
  using (public.has_aal2());
