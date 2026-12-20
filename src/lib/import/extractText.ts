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

function decodeXml(s: string): string {
  return s
    .replace(/<[^>]+>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t\u00a0]+/g, " ")
    .trim();
}

const MONEY_LABEL = /capital|apport|montant|lib[ée]r/i;

/**
 * Lit les feuilles ligne par ligne : textes partagés ou « en ligne »,
 * nombres, et rapproche un libellé de la valeur qui le suit
 * (« Capital social » | 1500 devient « Capital social : 1500 euros »).
 */
function extractXlsxRows(zip: PizZip, shared: string[]): string | null {
  const sheets = Object.keys(zip.files).filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort();
  const lines: string[] = [];
  for (const name of sheets) {
    const xml = zip.files[name].asText();
    for (const row of xml.match(/<row\b[\s\S]*?<\/row>/g) ?? []) {
      const cells: { text: string; numeric: boolean }[] = [];
      for (const c of row.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) ?? []) {
        const type = /\bt="([^"]*)"/.exec(c)?.[1];
        let text = "";
        let numeric = false;
        if (type === "s") text = shared[Number(/<v>(\d+)<\/v>/.exec(c)?.[1])] ?? "";
        else if (type === "inlineStr") text = decodeXml(c.match(/<is>[\s\S]*?<\/is>/)?.[0] ?? "");
        else if (type === "str") text = decodeXml(/<v>([\s\S]*?)<\/v>/.exec(c)?.[1] ?? "");
        else {
          text = (/<v>([^<]*)<\/v>/.exec(c)?.[1] ?? "").trim();
          numeric = text !== "";
        }
        if (text) cells.push({ text, numeric });
      }
      if (cells.length === 0) continue;
      if (cells.length >= 2 && !cells[0].numeric && cells[1].numeric && !cells[0].text.includes(":")) {
        const unit = MONEY_LABEL.test(cells[0].text) ? " euros" : "";
        lines.push(`${cells[0].text} : ${cells[1].text}${unit}`);
        for (const extra of cells.slice(2)) lines.push(extra.text);
      } else {
        for (const c of cells) lines.push(c.text);
      }
    }
  }
  return lines.length ? lines.join("\n") : null;
}

function extractXlsxText(buffer: Buffer): string | null {
  try {
    const zip = new PizZip(buffer);
    const sharedFile = zip.files["xl/sharedStrings.xml"];
    const shared = sharedFile ? (sharedFile.asText().match(/<si\b[\s\S]*?<\/si>/g) ?? []).map(decodeXml) : [];
    const rows = extractXlsxRows(zip, shared);
    if (rows) return rows;
    return sharedFile ? stripXmlTags(sharedFile.asText()) : null;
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
