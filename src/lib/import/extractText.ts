import PizZip from "pizzip";
import type { RealFileType } from "./detectType";

export type ExtractedText = {
  text: string | null;
  method: "texte_natif" | "ocr_non_disponible";
};

function stripXmlTags(xml: string): string {
  return xml
    .replace(/<\/(w:p|si)>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ *\n[\s]*/g, "\n")
    .trim();
}

function extractDocxText(buffer: Buffer): string | null {
  try {
    const zip = new PizZip(buffer);
    const doc = zip.files["word/document.xml"];
    if (!doc) return null;
    return stripXmlTags(doc.asText());
  } catch {
    return null;
  }
}

function extractXlsxText(buffer: Buffer): string | null {
  try {
    const zip = new PizZip(buffer);
    const shared = zip.files["xl/sharedStrings.xml"];
    if (!shared) return null;
    return stripXmlTags(shared.asText());
  } catch {
    return null;
  }
}

/**
 * Extraction de texte réellement implémentée cette phase : uniquement pour
 * les conteneurs ZIP/OOXML (DOCX, XLSX), dont le texte est lisible
 * directement dans leur XML interne — aucune bibliothèque OCR n'est
 * branchée. Pour le PDF/JPEG/PNG, l'absence d'extraction est documentée
 * explicitement (extraction_method="ocr_non_disponible") plutôt que
 * simulée (voir ARCHITECTURE.md §8 et ROADMAP.md).
 */
export function extractNativeText(buffer: Buffer, realType: RealFileType): ExtractedText {
  if (realType === "docx") return { text: extractDocxText(buffer), method: "texte_natif" };
  if (realType === "xlsx") return { text: extractXlsxText(buffer), method: "texte_natif" };
  return { text: null, method: "ocr_non_disponible" };
}
