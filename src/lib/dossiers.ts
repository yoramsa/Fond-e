import type { DocumentBrut } from "@/lib/engine/evaluation";

/** Colonnes nécessaires au moteur pour évaluer un document. */
export const DOCUMENT_EVALUATION_SELECT =
  "id, manual_type, document_analyses(status, started_at, result, error_human, retryable)";

type DocumentRow = {
  id: string;
  manual_type: string | null;
  document_analyses: DocumentBrut["analyse"] | NonNullable<DocumentBrut["analyse"]>[];
};

export function toDocumentBrut(row: DocumentRow): DocumentBrut {
  const analyse = row.document_analyses;
  return {
    id: row.id,
    manual_type: row.manual_type,
    analyse: Array.isArray(analyse) ? (analyse[0] ?? null) : analyse,
  };
}
