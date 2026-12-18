import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { detectRealType, CONTENT_TYPE_BY_REAL_TYPE } from "./detectType";
import { classifyPiece } from "./classify";
import { extractNativeText } from "./extractText";
import { safeExtractZip } from "./safeExtractZip";

export type ImportFileInput = { filename: string; buffer: Buffer };

export type ImportFileResult = {
  filename: string;
  pieceId: string | null;
  status: "recue" | "a_classer" | "quarantaine" | "doublon";
  kind: string | null;
  detail: string;
};

export type ImportBatchResult = {
  batchId: string;
  filesTotal: number;
  filesQuarantined: number;
  filesDuplicate: number;
  results: ImportFileResult[];
};

export class ImportValidationError extends Error {}

const MAX_FILES_PER_UPLOAD = 50;
const MAX_SINGLE_FILE_BYTES = 25 * 1024 * 1024; // 25 Mo
const MAX_TOTAL_UPLOAD_BYTES = 150 * 1024 * 1024; // 150 Mo

function sanitizeFilename(name: string): string {
  const base = name.split(/[/\\]/).pop() || "fichier";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 150);
  return cleaned || "fichier";
}

/**
 * Déplie les archives ZIP de premier niveau en fichiers individuels.
 * Une archive imbriquée (ZIP dans ZIP) n'est pas ré-extraite — elle est
 * mise en quarantaine par l'appelant, pour borner l'amplification
 * possible d'une archive malveillante.
 */
function flattenFiles(files: ImportFileInput[]): { flat: ImportFileInput[]; quarantined: ImportFileResult[] } {
  const flat: ImportFileInput[] = [];
  const quarantined: ImportFileResult[] = [];

  for (const file of files) {
    const realType = detectRealType(file.buffer);
    if (realType !== "zip") {
      flat.push(file);
      continue;
    }
    const extraction = safeExtractZip(file.buffer);
    if (!extraction.ok) {
      quarantined.push({ filename: file.filename, pieceId: null, status: "quarantaine", kind: null, detail: extraction.reason });
      continue;
    }
    for (const entry of extraction.entries) {
      if (detectRealType(entry.buffer) === "zip") {
        quarantined.push({
          filename: `${file.filename} » ${entry.filename}`,
          pieceId: null,
          status: "quarantaine",
          kind: null,
          detail: "Archive imbriquée non prise en charge cette phase.",
        });
        continue;
      }
      flat.push({ filename: entry.filename, buffer: entry.buffer });
    }
  }

  return { flat, quarantined };
}

export type ProcessImportParams = {
  dossierId: string;
  cabinetId: string;
  actorId: string;
  files: ImportFileInput[];
  source: "upload_direct" | "zip_extrait";
  originalFilenameZip?: string;
};

/**
 * Traite un dépôt de pièces pour un dossier : extraction sécurisée des
 * archives, vérification du type réel (jamais l'extension ou le
 * Content-Type déclaré), détection de doublons par empreinte de contenu,
 * classification déterministe, dépôt dans le stockage privé, et
 * journalisation de l'import (import_batches). Aucune invention : un
 * document illisible ou d'un type suspect est mis en quarantaine plutôt
 * que traité à l'aveugle.
 */
export async function processImport(supabase: SupabaseClient, params: ProcessImportParams): Promise<ImportBatchResult> {
  const { dossierId, cabinetId, actorId, source, originalFilenameZip } = params;

  if (params.files.length === 0) {
    throw new ImportValidationError("Aucun fichier à importer.");
  }
  if (params.files.length > MAX_FILES_PER_UPLOAD) {
    throw new ImportValidationError(`Trop de fichiers en un seul dépôt (maximum ${MAX_FILES_PER_UPLOAD}).`);
  }
  let totalBytes = 0;
  for (const file of params.files) {
    if (file.buffer.length > MAX_SINGLE_FILE_BYTES) {
      throw new ImportValidationError(`« ${file.filename} » dépasse la taille maximale autorisée par fichier.`);
    }
    totalBytes += file.buffer.length;
  }
  if (totalBytes > MAX_TOTAL_UPLOAD_BYTES) {
    throw new ImportValidationError("Le dépôt dépasse la taille totale maximale autorisée.");
  }

  const { data: batch, error: batchError } = await supabase
    .from("import_batches")
    .insert({
      dossier_id: dossierId,
      created_by: actorId,
      source,
      original_filename_zip: originalFilenameZip ?? null,
      files_total: params.files.length,
      status: "en_cours",
    })
    .select("id")
    .single();
  if (batchError || !batch) {
    throw new Error(`Échec de création du lot d'import : ${batchError?.message ?? "inconnu"}.`);
  }
  const batchId: string = batch.id;

  const { flat, quarantined: quarantinedFromZip } = flattenFiles(params.files);
  const results: ImportFileResult[] = [...quarantinedFromZip];

  // La classification ne peut déterminer qu'un document est une pièce
  // d'identité en général, pas à quel associé elle appartient (ça
  // suppose de lire le nom sur le document, non implémenté cette phase
  // sans OCR). Dans le périmètre actuel (SASU à associé unique), ce
  // n'est pas ambigu : s'il n'y a qu'un seul associé déclaré, on peut
  // affecter la pièce sans risque. Sinon elle reste générique, à
  // affecter manuellement par le cabinet.
  const { data: associesForDossier } = await supabase.from("associes").select("position").eq("dossier_id", dossierId).order("position");
  const soleAssociePosition = associesForDossier && associesForDossier.length === 1 ? associesForDossier[0].position : null;

  for (const file of flat) {
    const sha256 = createHash("sha256").update(file.buffer).digest("hex");
    const realType = detectRealType(file.buffer);

    if (realType === "inconnu" || realType === "zip") {
      const { error } = await supabase.from("pieces").insert({
        dossier_id: dossierId,
        kind: "a_classer",
        status: "quarantaine",
        original_filename: file.filename,
        sha256,
        quarantine_reason:
          realType === "zip"
            ? "Archive imbriquée non prise en charge cette phase."
            : "Type de fichier non reconnu par signature binaire (incohérent avec un document attendu, possible usurpation d'extension).",
        import_batch_id: batchId,
      });
      results.push({
        filename: file.filename,
        pieceId: null,
        status: "quarantaine",
        kind: null,
        detail: error ? `Échec d'enregistrement : ${error.message}` : "Type de fichier non reconnu, mis en quarantaine.",
      });
      continue;
    }

    const { data: duplicate } = await supabase
      .from("pieces")
      .select("id, kind")
      .eq("dossier_id", dossierId)
      .eq("sha256", sha256)
      .neq("status", "quarantaine")
      .limit(1)
      .maybeSingle();

    if (duplicate) {
      const { data: piece, error } = await supabase
        .from("pieces")
        .insert({
          dossier_id: dossierId,
          kind: duplicate.kind,
          status: "doublon",
          original_filename: file.filename,
          sha256,
          duplicate_of_piece_id: duplicate.id,
          import_batch_id: batchId,
        })
        .select("id")
        .single();
      results.push({
        filename: file.filename,
        pieceId: piece?.id ?? null,
        status: "doublon",
        kind: duplicate.kind,
        detail: error ? `Échec d'enregistrement : ${error.message}` : "Contenu identique à une pièce déjà importée (doublon détecté par empreinte).",
      });
      continue;
    }

    const extracted = extractNativeText(file.buffer, realType);
    const classification = classifyPiece({ filename: file.filename, extractedText: extracted.text, realType });
    const resolvedKind =
      classification.kind === "identite" && soleAssociePosition !== null
        ? `identite_associe_${soleAssociePosition}`
        : classification.kind;
    const status = classification.kind !== "a_classer" && classification.confidence >= 0.5 ? "recue" : "a_classer";

    const { data: piece, error: pieceError } = await supabase
      .from("pieces")
      .insert({
        dossier_id: dossierId,
        kind: resolvedKind,
        status,
        original_filename: file.filename,
        sha256,
        detected_content_type: CONTENT_TYPE_BY_REAL_TYPE[realType],
        classification_confidence: classification.confidence,
        ocr_requis: extracted.method === "ocr_non_disponible",
        import_batch_id: batchId,
        uploaded_by: actorId,
        uploaded_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (pieceError || !piece) {
      results.push({
        filename: file.filename,
        pieceId: null,
        status: "quarantaine",
        kind: null,
        detail: `Échec d'enregistrement : ${pieceError?.message ?? "inconnu"}.`,
      });
      continue;
    }

    const storagePath = `${cabinetId}/${dossierId}/${piece.id}/${sanitizeFilename(file.filename)}`;
    const { error: uploadError } = await supabase.storage.from("pieces").upload(storagePath, file.buffer, {
      contentType: CONTENT_TYPE_BY_REAL_TYPE[realType],
      // Chemin unique (identifiant de la pièce) : pas besoin d'écraser.
      upsert: false,
    });

    if (uploadError) {
      await supabase.from("pieces").update({ status: "quarantaine", quarantine_reason: `Échec de dépôt dans le stockage : ${uploadError.message}` }).eq("id", piece.id);
      results.push({ filename: file.filename, pieceId: piece.id, status: "quarantaine", kind: resolvedKind, detail: `Échec de dépôt : ${uploadError.message}` });
      continue;
    }

    await supabase.from("pieces").update({ storage_path: storagePath, content_type: CONTENT_TYPE_BY_REAL_TYPE[realType] }).eq("id", piece.id);

    // PDF et images : le texte est lu ensuite par analyzePending (OCR), hors de cette requête.
    if (extracted.text !== null) {
      await supabase.from("document_text_extracts").insert({ piece_id: piece.id, extracted_text: extracted.text, extraction_method: extracted.method });
    }

    results.push({
      filename: file.filename,
      pieceId: piece.id,
      status,
      kind: resolvedKind,
      detail: extracted.method === "ocr_non_disponible"
        ? "En attente de lecture (PDF ou image)."
        : status === "recue"
          ? `Classé automatiquement : ${resolvedKind} (confiance ${Math.round(classification.confidence * 100)}%).`
          : `Classification incertaine (${resolvedKind}, confiance ${Math.round(classification.confidence * 100)}%) — à confirmer manuellement.`,
    });
  }

  const filesQuarantined = results.filter((r) => r.status === "quarantaine").length;
  const filesDuplicate = results.filter((r) => r.status === "doublon").length;

  await supabase
    .from("import_batches")
    .update({
      files_total: results.length,
      files_quarantined: filesQuarantined,
      files_duplicate: filesDuplicate,
      status: "termine",
      completed_at: new Date().toISOString(),
    })
    .eq("id", batchId);

  return { batchId, filesTotal: results.length, filesQuarantined, filesDuplicate, results };
}
