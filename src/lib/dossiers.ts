import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { suivre, type DossierSuivi, type LienClient, type Suivi } from "@/lib/engine/demandes";
import { isUuid } from "@/lib/engine/documents";
import {
  evaluerDossier,
  type DocumentBrut,
  type DossierBrut,
  type EvaluationDossier,
  type Verification,
} from "@/lib/engine/evaluation";
import type { Information } from "@/lib/engine/informations";
import { suivreSignature } from "@/lib/engine/statuts/preparer";
import { MOTEUR } from "@/lib/engine/regles";

/** Tout ce que le moteur doit connaître d'un dossier pour l'évaluer et dire quoi faire ensuite. */
export const EVALUATION_SELECT = `formality_type, client_full_name, company_name, contact_autorise,
  documents(id, original_filename, manual_type, size_bytes, created_at, origine, element_id,
    document_analyses(status, started_at, result, error_human, retryable)),
  verifications(document_id, cible, empreinte, valeur),
  informations(code, valeur, origine, updated_at),
  demandes(id, destinataire, message, created_at, annulee_le,
    demande_elements(id, genre, code, libelle, aide, provisoire, rang, created_at)),
  liens_client(created_at, expire_le, revoque_le, premier_acces)`;

type Analyse = DocumentBrut["analyse"];
type OrigineDocument = "cabinet" | "equipe" | "client";
type LigneDocument = Omit<DocumentBrut, "analyse"> & {
  size_bytes: number | null;
  created_at: string;
  origine: OrigineDocument;
  element_id: string | null;
  document_analyses: Analyse | NonNullable<Analyse>[];
};
export type LigneDossier = DossierBrut &
  Pick<DossierSuivi, "contact_autorise" | "demandes"> & {
    informations: Information[];
    documents: LigneDocument[];
    verifications: Verification[];
    liens_client: LienClient[];
  };

export function evaluer(ligne: LigneDossier): { evaluation: EvaluationDossier; suivi: Suivi } {
  const documents = [...ligne.documents]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(({ document_analyses: analyse, ...document }) => ({
      ...document,
      analyse: Array.isArray(analyse) ? (analyse[0] ?? null) : analyse,
    }));
  const evaluation = evaluerDossier(ligne, documents, ligne.verifications, MOTEUR);
  return { evaluation, suivi: suivreSignature(ligne, evaluation, suivre(ligne, evaluation)) };
}

export type DossierCharge = LigneDossier & {
  id: string;
  ref: string;
  client_email: string;
  created_at: string;
  cabinet_id: string;
  responsable: string | null;
};
export type DossierEvalue = { dossier: DossierCharge; evaluation: EvaluationDossier; suivi: Suivi };

const CHARGE = `id, ref, client_email, created_at, cabinet_id, responsable, ${EVALUATION_SELECT}`;

/** Charge un dossier et son évaluation. `cabinetId` absent : équipe ou supervision. */
export async function chargerDossier(
  supabase: SupabaseClient,
  id: string,
  cabinetId?: string
): Promise<DossierEvalue | null> {
  if (!isUuid(id)) return null;
  let requete = supabase
    .from("dossiers")
    .select(CHARGE)
    .eq("id", id);
  if (cabinetId) requete = requete.eq("cabinet_id", cabinetId);
  const { data, error } = await requete.maybeSingle<DossierCharge>();
  if (error) throw new Error(`Lecture du dossier impossible : ${error.message}`);
  return data ? { dossier: data, ...evaluer(data) } : null;
}

/** Le même dossier, lu une seule fois par affichage : l'en-tête et l'onglet se le partagent. */
export const lireDossier = cache((supabase: SupabaseClient, id: string) => chargerDossier(supabase, id));

/** Plusieurs dossiers d'un coup, pour dire en clair quoi faire dans chacun. */
export async function chargerDossiers(supabase: SupabaseClient, ids: readonly string[]): Promise<Map<string, DossierEvalue>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase
    .from("dossiers")
    .select(CHARGE)
    .in("id", ids)
    .overrideTypes<DossierCharge[], { merge: false }>();
  if (error) throw new Error(`Lecture des dossiers impossible : ${error.message}`);
  return new Map(data.map((dossier) => [dossier.id, { dossier, ...evaluer(dossier) }]));
}
