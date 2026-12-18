-- Lecture réelle des PDF, scans et photos (OCR local), tâches « sans objet »,
-- ordre des tâches de fin de parcours, cabinet de démonstration.

alter table public.pieces drop constraint pieces_status_check;
alter table public.pieces add constraint pieces_status_check
  check (status in ('manquante', 'a_classer', 'recue', 'a_remplacer', 'quarantaine', 'doublon', 'illisible'));

alter table public.document_text_extracts drop constraint document_text_extracts_extraction_method_check;
alter table public.document_text_extracts add constraint document_text_extracts_extraction_method_check
  check (extraction_method in ('texte_natif', 'ocr_non_disponible', 'pdf_texte', 'ocr_pdf', 'ocr_image'));
alter table public.document_text_extracts
  add column if not exists confidence numeric,
  add column if not exists unreadable boolean not null default false,
  add column if not exists duration_ms integer;

-- Une tâche qui ne s'applique pas au dossier n'est jamais « terminée » : elle est « non_applicable ».
alter table public.dossier_tasks drop constraint dossier_tasks_status_check;
alter table public.dossier_tasks add constraint dossier_tasks_status_check
  check (status in ('a_faire', 'en_cours', 'bloquee', 'terminee', 'echec', 'non_applicable'));

-- Le Kbis ne peut être récupéré qu'après la régularisation éventuelle (fin de l'étape 6).
update public.workflow_task_definitions set depends_on = array['t6_nouvelle_soumission'] where code = 't7_recuperation_kbis';

alter table public.cabinets add column if not exists is_demo boolean not null default false;
comment on column public.cabinets.is_demo is 'Espace de démonstration : données fictives uniquement, réinitialisable.';
