"use server";

import { revalidatePath } from "next/cache";
import { requireCabinetMember } from "@/lib/auth/guards";
import { logEvent } from "@/lib/engine/audit";
import { buildStoragePath, isAllowedFile, isUuid } from "@/lib/engine/documents";
import { isPieceCode, pieceDefinition } from "@/lib/engine/pieces";
import { lancerLecture } from "@/lib/lecture/lancer";

export type RegisterResult =
  | { success: true; duplicate: boolean }
  | { success: false; retryable: boolean; error: string };

const UNIQUE_VIOLATION = "23505";

/**
 * Enregistre un fichier que le navigateur vient d'envoyer directement dans le
 * stockage privé. Rien de ce qu'annonce le navigateur n'est cru : le chemin est
 * reconstruit ici et la taille relue dans le stockage. Rejouable sans doublon.
 */
export async function registerDocumentAction(input: {
  dossierId: string;
  uploadId: string;
  filename: string;
  attempts: number;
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

  const contexte = { supabase, userId: user.id, cabinetId };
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
    // Un envoi précédent a pu s'interrompre avant la lecture : la relancer est sans risque.
    const { data: existing } = await supabase
      .from("documents")
      .select("id")
      .eq("storage_path", path)
      .maybeSingle();
    if (existing) await lancerLecture(contexte, existing.id);
    return { success: true, duplicate };
  }
  if (insertError) {
    console.error("[documents] enregistrement échoué", insertError);
    return { success: false, retryable: true, error: "Enregistrement impossible. Réessayez." };
  }

  await logEvent(supabase, {
    cabinetId,
    dossierId: input.dossierId,
    category: "metier",
    actorUserId: user.id,
    eventType: "document_depose",
    messageHuman: `Document « ${filename} » déposé${
      duplicate ? " (un fichier du même nom existait déjà sur ce dossier)" : ""
    }.`,
    detail: {
      filename,
      size_bytes: size,
      content_type: stored.contentType ?? null,
      duplicate,
      tentatives: Number(input.attempts) || 1,
    },
  });

  await lancerLecture(contexte, created.id);

  revalidatePath(`/cabinet/dossiers/${input.dossierId}`);
  revalidatePath("/cabinet");
  return { success: true, duplicate };
}

export async function reportUploadFailureAction(input: {
  dossierId: string;
  filename: string;
  sizeBytes: number;
  attempts: number;
  technical: string;
}): Promise<void> {
  const { supabase, user, cabinetId } = await requireCabinetMember();
  if (!isUuid(input.dossierId)) return;

  const filename = String(input.filename).slice(0, 255);
  await logEvent(supabase, {
    cabinetId,
    dossierId: input.dossierId,
    category: "systeme",
    actorUserId: user.id,
    eventType: "document_envoi_echoue",
    messageHuman: `L'envoi du document « ${filename} » n'a pas abouti. Il peut être relancé.`,
    detail: {
      filename,
      size_bytes: Number(input.sizeBytes) || 0,
      tentative: Number(input.attempts) || 1,
      erreur: String(input.technical).slice(0, 500),
    },
  });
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

export async function readDocumentAction(documentId: string): Promise<DocumentActionResult> {
  const { supabase, user, cabinetId } = await requireCabinetMember();
  if (!isUuid(documentId)) return { success: false, error: "Demande invalide." };

  const outcome = await lancerLecture({ supabase, userId: user.id, cabinetId }, documentId);
  if (outcome === "non_configuree") {
    return { success: false, error: "La lecture automatique n'est pas encore activée." };
  }
  if (outcome === "ignoree") {
    return {
      success: false,
      error: "Lecture déjà faite, déjà en cours ou relancée trop de fois. Actualisez la page.",
    };
  }
  return { success: true };
}

/** Le cabinet a toujours le dernier mot sur le type d'une pièce. `null` annule sa correction. */
export async function setDocumentTypeAction(
  documentId: string,
  type: string | null
): Promise<DocumentActionResult> {
  const { supabase, user, cabinetId } = await requireCabinetMember();
  if (!isUuid(documentId) || (type !== null && !isPieceCode(type))) {
    return { success: false, error: "Demande invalide." };
  }

  const { data: document, error } = await supabase
    .from("documents")
    .update({ manual_type: type })
    .eq("id", documentId)
    .eq("cabinet_id", cabinetId)
    .select("dossier_id, original_filename")
    .maybeSingle();
  if (error || !document) {
    if (error) console.error("[documents] correction échouée", error);
    return { success: false, error: "Modification non enregistrée. Réessayez." };
  }

  await logEvent(supabase, {
    cabinetId,
    dossierId: document.dossier_id,
    category: "metier",
    actorUserId: user.id,
    eventType: "document_type_corrige",
    messageHuman: type
      ? `Document « ${document.original_filename} » classé par le cabinet : ${pieceDefinition(type).label}.`
      : `Classement manuel du document « ${document.original_filename} » annulé par le cabinet.`,
    detail: { document_id: documentId, type },
  });

  revalidatePath(`/cabinet/dossiers/${document.dossier_id}`);
  revalidatePath("/cabinet");
  return { success: true };
}
