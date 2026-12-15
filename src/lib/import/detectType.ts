import PizZip from "pizzip";

export type RealFileType = "pdf" | "png" | "jpg" | "docx" | "xlsx" | "zip" | "inconnu";

/**
 * Détermine le type réel d'un fichier par sa signature binaire (magic
 * bytes), jamais par son extension ou le Content-Type déclaré par le
 * navigateur (section 8 du cahier des charges / SECURITY.md §5).
 */
export function detectRealType(buffer: Buffer): RealFileType {
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString("ascii") === "%PDF") return "pdf";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";

  const isZipContainer =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07);

  if (!isZipContainer) return "inconnu";

  // DOCX/XLSX sont des conteneurs ZIP (OOXML) : on regarde le contenu
  // pour les distinguer d'une archive ZIP ordinaire.
  try {
    const zip = new PizZip(buffer);
    if (zip.files["word/document.xml"]) return "docx";
    if (zip.files["xl/workbook.xml"]) return "xlsx";
  } catch {
    return "inconnu";
  }
  return "zip";
}

export const ACCEPTED_TYPES: RealFileType[] = ["pdf", "png", "jpg", "docx", "xlsx", "zip"];

export const CONTENT_TYPE_BY_REAL_TYPE: Record<Exclude<RealFileType, "inconnu" | "zip">, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
