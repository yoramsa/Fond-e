import PizZip from "pizzip";

export type ExtractedEntry = { filename: string; buffer: Buffer };

export type ZipExtractionResult =
  | { ok: true; entries: ExtractedEntry[] }
  | { ok: false; reason: string };

const MAX_ENTRIES = 100;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 150 * 1024 * 1024; // 150 Mo
const MAX_SINGLE_ENTRY_BYTES = 50 * 1024 * 1024; // 50 Mo

/**
 * Extraction sécurisée d'une archive ZIP : bornes sur le nombre d'entrées
 * et la taille décompressée (protection anti « zip bomb »), dossiers
 * ignorés, et aucune confiance accordée au chemin de l'entrée au-delà de
 * son nom de fichier final (le chemin de stockage réel est reconstruit
 * par processImport.ts à partir de l'identifiant de pièce généré côté
 * serveur, jamais à partir du nom fourni dans l'archive — donc aucun
 * risque de "zip slip" vers un autre dossier/cabinet).
 */
export function safeExtractZip(buffer: Buffer): ZipExtractionResult {
  let zip: PizZip;
  try {
    zip = new PizZip(buffer);
  } catch {
    return { ok: false, reason: "Archive ZIP illisible ou corrompue." };
  }

  const names = Object.keys(zip.files).filter((name) => !zip.files[name].dir);
  if (names.length === 0) {
    return { ok: false, reason: "Archive ZIP vide." };
  }
  if (names.length > MAX_ENTRIES) {
    return { ok: false, reason: `Archive refusée : ${names.length} fichiers, maximum ${MAX_ENTRIES}.` };
  }

  const entries: ExtractedEntry[] = [];
  let totalBytes = 0;
  for (const name of names) {
    const file = zip.files[name];
    let content: Buffer;
    try {
      content = file.asNodeBuffer();
    } catch {
      return { ok: false, reason: `Échec de décompression de « ${name} ».` };
    }
    if (content.length > MAX_SINGLE_ENTRY_BYTES) {
      return { ok: false, reason: `Archive refusée : « ${name} » dépasse la taille maximale autorisée.` };
    }
    totalBytes += content.length;
    if (totalBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      return { ok: false, reason: "Archive refusée : taille décompressée totale excessive (protection anti zip-bomb)." };
    }
    // On ne garde que le segment final du nom : le chemin de stockage réel
    // n'en dépend jamais (voir ci-dessus), c'est une simple étiquette.
    const baseName = name.split("/").pop() || name;
    entries.push({ filename: baseName, buffer: content });
  }

  return { ok: true, entries };
}
