"use server";

import { revalidatePath } from "next/cache";
import { requireCabinetMember } from "@/lib/auth/guards";
import { logEvent } from "@/lib/engine/audit";
import { buildStoragePath, isAllowedFile, isUuid } from "@/lib/engine/documents";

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

  const { error: insertError } = await supabase.from("documents").insert({
    dossier_id: input.dossierId,
    cabinet_id: cabinetId,
    storage_path: path,
    original_filename: filename,
    content_type: stored.contentType ?? null,
    size_bytes: size,
    uploaded_by: user.id,
  });

  if (insertError?.code === UNIQUE_VIOLATION) {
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
