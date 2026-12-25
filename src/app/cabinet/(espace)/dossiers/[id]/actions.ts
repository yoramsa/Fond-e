"use server";

import { revalidatePath } from "next/cache";
import { requireCabinetMember } from "@/lib/auth/guards";
import { buildStoragePath, isAllowedFile, isUuid } from "@/lib/engine/documents";
import { lireCible } from "@/lib/engine/evaluation";
import { formalite } from "@/lib/engine/formalites";
import { champDefinition, isPieceCode } from "@/lib/engine/pieces";
import { forme } from "@/lib/engine/valeurs";

export type RegisterResult =
  | { success: true; documentId: string; duplicate: boolean }
  | { success: false; retryable: boolean; error: string };

const UNIQUE_VIOLATION = "23505";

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
}): Promise<RegisterResult> {
  const { supabase, user, cabinetId } = await requireCabinetMember();
  const filename = String(input.filename).slice(0, 255);

  if (!isUuid(input.dossierId) || !isUuid(input.uploadId)) {
    return { success: false, retryable: false, error: "Demande invalide." };
  }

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
  const { supabase, cabinetId } = await requireCabinetMember();
  if (!isUuid(input.dossierId)) return;

  const { error } = await supabase.from("signalements_envoi").insert({
    cabinet_id: cabinetId,
    dossier_id: input.dossierId,
    filename: String(input.filename).slice(0, 255),
    size_bytes: Math.trunc(Number(input.sizeBytes)) || 0,
    erreur: String(input.technical).slice(0, 500),
  });
  if (error) console.error("[documents] signalement échoué", error);
}

export async function getDocumentSignedUrlAction(
  documentId: string
): Promise<{ url: string } | { error: string }> {
  const { supabase, cabinetId } = await requireCabinetMember();

  const { data: doc } = await supabase
    .from("documents")
    .select("storage_path, cabinet_id, original_filename")
    .eq("id", documentId)
    .maybeSingle();

  if (!doc || doc.cabinet_id !== cabinetId) {
    return { error: "Document introuvable." };
  }

  const { data, error } = await supabase.storage
    .from("documents")
    .createSignedUrl(doc.storage_path, 60, { download: doc.original_filename });

  if (error || !data) {
    return { error: "Lien de téléchargement indisponible. Réessayez." };
  }

  return { url: data.signedUrl };
}

export type DocumentActionResult = { success: true } | { success: false; error: string };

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
      return empreinte ? null : "Demande invalide.";
    default:
      return "Demande invalide.";
  }
}

/** Enregistre la réponse d'une personne à un doute. `annuler` la retire. */
export async function repondreAction(reponse: Reponse, annuler = false): Promise<DocumentActionResult> {
  const { supabase, user, cabinetId } = await requireCabinetMember();
  const { dossierId, documentId } = reponse;
  const cible = String(reponse.cible);
  if (!isUuid(dossierId) || (documentId !== null && !isUuid(documentId)) || cible.length > 300) {
    return { success: false, error: "Demande invalide." };
  }

  const { data: dossier } = await supabase
    .from("dossiers")
    .select("formality_type")
    .eq("id", dossierId)
    .eq("cabinet_id", cabinetId)
    .maybeSingle();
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
        cabinet_id: cabinetId,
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

  revalidatePath("/cabinet/(espace)", "layout");
  return { success: true };
}

/**
 * Le cabinet a toujours le dernier mot sur le type d'une pièce. `null` annule sa
 * correction. La page demande ensuite la relecture, puis s'actualise.
 */
export async function setDocumentTypeAction(
  documentId: string,
  type: string | null
): Promise<DocumentActionResult> {
  const { supabase, cabinetId } = await requireCabinetMember();
  if (!isUuid(documentId) || (type !== null && !isPieceCode(type))) {
    return { success: false, error: "Demande invalide." };
  }

  const { data: document, error } = await supabase
    .from("documents")
    .update({ manual_type: type })
    .eq("id", documentId)
    .eq("cabinet_id", cabinetId)
    .select("id")
    .maybeSingle();
  if (error || !document) {
    if (error) console.error("[documents] correction échouée", error);
    return { success: false, error: "Modification non enregistrée. Réessayez." };
  }

  return { success: true };
}
