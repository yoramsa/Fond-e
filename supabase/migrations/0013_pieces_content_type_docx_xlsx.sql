-- Légalgo B2B — l'import intelligent (section 8) accepte des pièces DOCX et
-- XLSX (ex. tableau de répartition du capital remis par le client), en plus
-- des PDF/JPEG/PNG déjà couverts. Les archives ZIP ne sont jamais stockées
-- telles quelles : elles sont extraites par le pipeline d'import
-- (lib/import/processImport.ts) et seul leur contenu devient des pièces.

alter table public.pieces drop constraint pieces_content_type_check;
alter table public.pieces add constraint pieces_content_type_check
  check (
    content_type in (
      'application/pdf',
      'image/jpeg',
      'image/png',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )
  );
