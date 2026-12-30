"use server";

import { estEnvoi } from "@/lib/engine/formalites";
import { SANS_OBJET } from "@/lib/engine/informations";
import { portee, requireEquipe, requireIntervenant, type Personne } from "@/lib/auth/guards";
import { buildStoragePath, isAllowedFile, isUuid } from "@/lib/engine/documents";
import { AnalyseSchema, typeRefuse } from "@/lib/engine/analyse";
import { CIBLE_HORS_SUJET, lireCible } from "@/lib/engine/evaluation";
import { formalite } from "@/lib/engine/formalites";
import { lireReponses } from "@/lib/engine/demandes";
import { champDefinition, isPieceCode } from "@/lib/engine/pieces";
import { forme } from "@/lib/engine/valeurs";

export type RegisterResult =
  | { success: true; documentId: string; duplicate: boolean }
  | { success: false; retryable: boolean; error: string };

const UNIQUE_VIOLATION = "23505";

/** Le dossier, s'il est accessible à cette personne : le sien pour un cabinet, tous pour l'équipe. */
async function trouverDossier(
  personne: Personne,
  id: string
): Promise<{ cabinet_id: string; formality_type: string } | null> {
  if (!isUuid(id)) return null;
  let requete = personne.supabase.from("dossiers").select("cabinet_id, formality_type").eq("id", id);
  const cabinetId = portee(personne);
  if (cabinetId) requete = requete.eq("cabinet_id", cabinetId);
  return (await requete.maybeSingle()).data;
}

/**
 * Enregistre un fichier que le navigateur vient d'envoyer directement dans le
 * stockage privé. Rien de ce qu'annonce le navigateur n'est cru : le chemin est
 * reconstruit ici et la taille relue dans le stockage. Rejouable sans doublon.
 * La lecture est demandée ensuite par la page, au moteur qui en est seul chargé.
 */
export async function registerDocumentAction(input: {
  dossierId: string;
  uploadId: string;
  filename: string;
  /** Élément demandé auquel ce document répond. */
  elementId?: string;
}): Promise<RegisterResult> {
  const personne = await requireIntervenant();
  const { supabase, user } = personne;
  const filename = String(input.filename).slice(0, 255);

  const dossier = await trouverDossier(personne, input.dossierId);
  if (!dossier || !isUuid(input.uploadId) || (input.elementId !== undefined && !isUuid(input.elementId))) {
    return { success: false, retryable: false, error: "Demande invalide." };
  }
  const cabinetId = dossier.cabinet_id;

  const path = buildStoragePath(cabinetId, input.dossierId, input.uploadId, filename);
  const bucket = supabase.storage.from("documents");
  const { data: stored, error: infoError } = await bucket.info(path);

  if (infoError || !stored) {
    return { success: false, retryable: true, error: "Fichier non reçu. Réessayez." };
  }

  const size = stored.size ?? 0;
  const check = isAllowedFile(filename, size);
  if (!check.ok) {
    await bucket.remove([path]);
    return { success: false, retryable: false, error: check.reason };
  }

  const { data: sameName } = await supabase
    .from("documents")
    .select("id")
    .eq("dossier_id", input.dossierId)
    .eq("original_filename", filename)
    .neq("storage_path", path)
    .limit(1);
  const duplicate = (sameName?.length ?? 0) > 0;

  const { data: created, error: insertError } = await supabase
    .from("documents")
    .insert({
      dossier_id: input.dossierId,
      cabinet_id: cabinetId,
      storage_path: path,
      original_filename: filename,
      content_type: stored.contentType ?? null,
      size_bytes: size,
      uploaded_by: user.id,
      element_id: input.elementId ?? null,
    })
    .select("id")
    .single();

  if (insertError?.code === UNIQUE_VIOLATION) {
    const { data: existing } = await supabase
      .from("documents")
      .select("id")
      .eq("storage_path", path)
      .maybeSingle();
    if (existing) return { success: true, documentId: existing.id, duplicate };
  }
  if (insertError || !created) {
    console.error("[documents] enregistrement échoué", insertError);
    return { success: false, retryable: true, error: "Enregistrement impossible. Réessayez." };
  }

  // La page s'actualise après avoir demandé la lecture, pour ne pas montrer un document en attente.
  return { success: true, documentId: created.id, duplicate };
}

/** Ce que dit le navigateur ne se vérifie pas : un signalement pour la supervision, hors du journal d'audit. */
export async function reportUploadFailureAction(input: {
  dossierId: string;
  filename: string;
  sizeBytes: number;
  technical: string;
}): Promise<void> {
  const personne = await requireIntervenant();
  const dossier = await trouverDossier(personne, input.dossierId);
  if (!dossier) return;

  const { error } = await personne.supabase.from("signalements_envoi").insert({
    cabinet_id: dossier.cabinet_id,
    dossier_id: input.dossierId,
    filename: String(input.filename).slice(0, 255),
    size_bytes: Math.trunc(Number(input.sizeBytes)) || 0,
    erreur: String(input.technical).slice(0, 500),
  });
  if (error) console.error("[documents] signalement échoué", error);
}

/** `aJour` : la page remise à jour est déjà dans la réponse, inutile de la redemander. */
export type DocumentActionResult = { success: true; aJour?: true } | { success: false; error: string };

export type Reponse = {
  dossierId: string;
  documentId: string | null;
  cible: string;
  empreinte?: string;
  valeur?: string;
};

function verifierReponse({ cible, empreinte, valeur }: Reponse, formalityType: string): string | null {
  const { genre, champ } = lireCible(cible);
  switch (genre) {
    case "champ": {
      if (!champ || !valeur?.trim()) return "Saisissez une valeur.";
      const { type, label } = champDefinition(champ);
      return forme(type, valeur) === null ? `Valeur non valable pour « ${label} ».` : null;
    }
    case "signature":
      return valeur === "oui" || valeur === "non" ? null : "Demande invalide.";
    case "condition": {
      const connue = formalite(formalityType)?.attentes.some(
        ({ code, condition }) => condition && cible === `condition:${code}`
      );
      return connue && (valeur === "oui" || valeur === "non") ? null : "Demande invalide.";
    }
    case "controle":
    case "comparaison":
      if (cible === CIBLE_HORS_SUJET) return null;
      return empreinte ? null : "Demande invalide.";
    default:
      return "Demande invalide.";
  }
}

/** Enregistre la décision de l'équipe sur un doute. `annuler` la retire. */
export async function repondreAction(reponse: Reponse, annuler = false): Promise<DocumentActionResult> {
  const personne = await requireEquipe();
  const { supabase, user } = personne;
  const { dossierId, documentId } = reponse;
  const cible = String(reponse.cible);
  if ((documentId !== null && !isUuid(documentId)) || cible.length > 300) {
    return { success: false, error: "Demande invalide." };
  }

  const dossier = await trouverDossier(personne, dossierId);
  if (!dossier) return { success: false, error: "Dossier introuvable." };

  if (annuler) {
    const requete = supabase.from("verifications").delete().eq("dossier_id", dossierId).eq("cible", cible);
    const { error } = await (documentId ? requete.eq("document_id", documentId) : requete.is("document_id", null));
    if (error) {
      console.error("[verifications] annulation échouée", error);
      return { success: false, error: "Modification non enregistrée. Réessayez." };
    }
  } else {
    const probleme = verifierReponse(reponse, dossier.formality_type);
    if (probleme) return { success: false, error: probleme };
    const { error } = await supabase.from("verifications").upsert(
      {
        cabinet_id: dossier.cabinet_id,
        dossier_id: dossierId,
        document_id: documentId,
        cible,
        empreinte: reponse.empreinte?.slice(0, 1000) ?? null,
        valeur: reponse.valeur?.trim().slice(0, 300) ?? null,
        created_by: user.id,
      },
      { onConflict: "dossier_id,document_id,cible" }
    );
    if (error) {
      console.error("[verifications] enregistrement échoué", error);
      return { success: false, error: "Réponse non enregistrée. Réessayez." };
    }
  }
  return { success: true };
}

/**
 * L'équipe a toujours le dernier mot sur le type d'une pièce. `null` annule sa
 * correction. La page demande ensuite la relecture, puis s'actualise.
 */
export async function setDocumentTypeAction(
  documentId: string,
  type: string | null
): Promise<DocumentActionResult> {
  const { supabase } = await requireEquipe();
  if (!isUuid(documentId) || (type !== null && !isPieceCode(type))) {
    return { success: false, error: "Demande invalide." };
  }
  const { data: lecture } = await supabase.from("document_analyses").select("result").eq("document_id", documentId).maybeSingle();
  if (typeRefuse(AnalyseSchema.safeParse(lecture?.result).data ?? null, type)) {
    return {
      success: false,
      error: "C'est le texte de l'annonce, pas la preuve de sa parution. Déposez l'attestation remise par le journal.",
    };
  }

  const { data: document, error } = await supabase
    .from("documents")
    .update({ manual_type: type })
    .eq("id", documentId)
    .select("id")
    .maybeSingle();
  if (error || !document) {
    if (error) console.error("[documents] correction échouée", error);
    return { success: false, error: "Modification non enregistrée. Réessayez." };
  }

  return { success: true };
}

export type ResultatReponses = { success: true } | { success: false; error: string; champs?: Record<string, string> };

/** Réponses du cabinet aux questions posées, ou informations renseignées par l'équipe. */
export async function renseignerAction(
  dossierId: string,
  reponses: Record<string, string>
): Promise<ResultatReponses> {
  const personne = await requireIntervenant();
  // Un accord, un envoi ou une comparaison passent par leur propre action, qui revérifie le texte. Ici, on peut seulement les annuler.
  if (Object.entries(reponses).some(([code, valeur]) => valeur !== SANS_OBJET && (["statuts_valides", "statuts_conformes", "accord_recu_de"].includes(code) || estEnvoi(code)))) {
    return { success: false, error: "Demande invalide." };
  }
  const dossier = await trouverDossier(personne, dossierId);
  if (!dossier) return { success: false, error: "Dossier introuvable." };
  const lues = lireReponses(dossier.formality_type, reponses);
  if ("erreurs" in lues) {
    return { success: false, error: "Certaines réponses sont à corriger. Rien n'a été enregistré.", champs: lues.erreurs };
  }
  if (Object.keys(lues.valeurs).length === 0) return { success: false, error: "Aucune réponse à enregistrer." };
  const { error } = await personne.supabase.rpc("renseigner", { p_dossier_id: dossierId, p_reponses: lues.valeurs });
  if (error) {
    console.error("[informations] enregistrement échoué", error);
    return { success: false, error: "Réponses non enregistrées. Réessayez." };
  }
  return { success: true };
}
