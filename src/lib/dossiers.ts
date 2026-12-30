import { type Suivi, suivre } from "@/lib/engine/parcours";
import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { avec, requireCabinetMember, requireEquipe, type CabinetContext, type EquipeContext } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { type Alerte, type Destinataire, type DossierSuivi, type LienClient } from "@/lib/engine/demandes";
import type { Cloture, Depot } from "@/lib/engine/depot";
import { isUuid } from "@/lib/engine/documents";
import {
  evaluerDossier,
  type DocumentBrut,
  type DossierBrut,
  type EvaluationDossier,
  type Verification,
} from "@/lib/engine/evaluation";
import type { Information } from "@/lib/engine/informations";
import { MOTEUR } from "@/lib/engine/regles";

/** Tout ce que le moteur doit connaître d'un dossier pour l'évaluer et dire quoi faire ensuite. */
export const EVALUATION_SELECT = `formality_type, client_full_name, company_name, contact_autorise,
  documents(id, original_filename, manual_type, size_bytes, created_at, origine, element_id,
    document_analyses(status, started_at, result, error_human, retryable)),
  verifications(document_id, cible, empreinte, valeur),
  informations(code, valeur, origine, updated_at),
  demandes(id, destinataire, message, created_at, annulee_le,
    demande_elements(id, genre, code, libelle, aide, provisoire, rang, created_at)),
  liens_client(created_at, expire_le, revoque_le, premier_acces),
  alertes_courrier(id, destinataire, genre, reglee_le),
  depots(id, reference, depose_le, etat, decide_le, motif, document_id, created_at,
    regularisations(id, recue_le, objectif_le, motif, repondue_le, reponse)),
  clotures(id, documents, cloture_le, rouverte_le, motif)`;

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
    alertes_courrier?: Alerte[];
    depots?: Depot[];
    clotures?: Cloture[];
  };

export function evaluer(ligne: LigneDossier): { evaluation: EvaluationDossier; suivi: Suivi } {
  const documents = [...ligne.documents]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(({ document_analyses: analyse, ...document }) => ({
      ...document,
      analyse: Array.isArray(analyse) ? (analyse[0] ?? null) : analyse,
    }));
  const evaluation = evaluerDossier(ligne, documents, ligne.verifications, MOTEUR);
  return { evaluation, suivi: suivre(ligne, evaluation) };
}

export type DossierCharge = LigneDossier & {
  id: string;
  ref: string;
  client_email: string;
  created_at: string;
  cabinet_id: string;
  responsable: string | null;
  cabinet: { name: string } | null;
  relances_en_pause: boolean;
  /** Lues par l'équipe seulement : un cabinet n'en reçoit aucune. */
  relances: { destinataire: Destinataire; etat: string; prochaine_le: string | null }[];
};
export type DossierEvalue<Plus = unknown> = { dossier: DossierCharge & Plus; evaluation: EvaluationDossier; suivi: Suivi };

const CHARGE = `id, ref, client_email, created_at, cabinet_id, responsable, cabinet:cabinets!dossiers_cabinet_id_fkey(name), relances_en_pause, relances(destinataire, etat, prochaine_le), ${EVALUATION_SELECT}`;

/** Charge un dossier et son évaluation. `cabinetId` absent : équipe ou supervision. */
export async function chargerDossier<Plus = unknown>(
  supabase: SupabaseClient,
  id: string,
  cabinetId?: string,
  plus?: string
): Promise<DossierEvalue<Plus> | null> {
  if (!isUuid(id)) return null;
  let requete = supabase
    .from("dossiers")
    .select(plus ? `${CHARGE}, ${plus}` : CHARGE)
    .eq("id", id);
  if (cabinetId) requete = requete.eq("cabinet_id", cabinetId);
  const { data, error } = await requete.maybeSingle<DossierCharge & Plus>();
  if (error) throw new Error(`Lecture du dossier impossible : ${error.message}`);
  return data ? { dossier: data, ...evaluer(data) } : null;
}

/** Le dossier ouvert par l'équipe, lu une seule fois par affichage : l'en-tête et l'onglet se le partagent. */
export const dossierEquipe = cache(async (id: string): Promise<[DossierEvalue | null, EquipeContext]> => {
  const [personne, charge] = await avec(requireEquipe(), chargerDossier(await createClient(), id));
  return [charge, personne];
});

/** Le dossier ouvert par son cabinet. Celui d'un autre cabinet n'existe pas, même pour qui a aussi un autre rôle. */
export async function dossierCabinet<Plus = unknown>(id: string, plus?: string): Promise<[DossierEvalue<Plus> | null, CabinetContext]> {
  const [personne, charge] = await avec(requireCabinetMember(), chargerDossier<Plus>(await createClient(), id, undefined, plus));
  return [charge?.dossier.cabinet_id === personne.cabinetId ? charge : null, personne];
}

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
