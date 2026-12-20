import PizZip from "pizzip";

const MAX_ENTRY = 8_000_000;

export function docxToText(buf: Uint8Array): string | null {
  try {
    const zip = new PizZip(buf);
    const f = zip.file("word/document.xml");
    if (!f) return null;
    const xml = f.asText();
    if (xml.length > MAX_ENTRY) return null;
    const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
    const text = xml
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<w:br[^>]*\/>/g, "\n")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .split("\n")
      .map((l) => decode(l).trimEnd())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return text || null;
  } catch {
    return null;
  }
}
