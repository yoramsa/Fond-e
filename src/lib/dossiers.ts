import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  evaluerDossier,
  type DocumentBrut,
  type DossierBrut,
  type EvaluationDossier,
  type Verification,
} from "@/lib/engine/evaluation";
import { isUuid } from "@/lib/engine/documents";
import { MOTEUR } from "@/lib/engine/regles";

/** Tout ce que le moteur doit connaître d'un dossier pour l'évaluer. */
export const EVALUATION_SELECT = `formality_type, client_full_name, company_name,
  documents(id, original_filename, manual_type, size_bytes, created_at,
    document_analyses(status, started_at, result, error_human, retryable)),
  verifications(document_id, cible, empreinte, valeur)`;

type Analyse = DocumentBrut["analyse"];
type LigneDocument = Omit<DocumentBrut, "analyse"> & {
  size_bytes: number | null;
  created_at: string;
  document_analyses: Analyse | NonNullable<Analyse>[];
};
export type LigneDossier = DossierBrut & { documents: LigneDocument[]; verifications: Verification[] };

export function evaluer(ligne: LigneDossier): EvaluationDossier {
  const documents = [...ligne.documents]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(({ document_analyses: analyse, ...document }) => ({
      ...document,
      analyse: Array.isArray(analyse) ? (analyse[0] ?? null) : analyse,
    }));
  return evaluerDossier(ligne, documents, ligne.verifications, MOTEUR);
}

export type DossierCharge = LigneDossier & {
  id: string;
  ref: string;
  client_email: string;
  created_at: string;
  cabinet_id: string;
};

/** Charge un dossier et son évaluation. `cabinetId` absent : supervision. */
export async function chargerDossier(
  supabase: SupabaseClient,
  id: string,
  cabinetId?: string
): Promise<{ dossier: DossierCharge; evaluation: EvaluationDossier } | null> {
  if (!isUuid(id)) return null;
  let requete = supabase
    .from("dossiers")
    .select(`id, ref, client_email, created_at, cabinet_id, ${EVALUATION_SELECT}`)
    .eq("id", id);
  if (cabinetId) requete = requete.eq("cabinet_id", cabinetId);
  const { data, error } = await requete.maybeSingle<DossierCharge>();
  if (error) throw new Error(`Lecture du dossier impossible : ${error.message}`);
  return data ? { dossier: data, evaluation: evaluer(data) } : null;
}
