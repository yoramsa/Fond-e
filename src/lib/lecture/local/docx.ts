import "server-only";
import type { TexteDocument } from "@/lib/engine/texte";

const ENTITES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };

/** Texte d'un fichier Word, une ligne par paragraphe et par ligne de tableau. */
export async function lireDocx(bytes: Buffer): Promise<TexteDocument> {
  const { default: mammoth } = await import("mammoth");
  const { value: html } = await mammoth.convertToHtml(
    { buffer: bytes },
    { convertImage: mammoth.images.imgElement(async () => ({ src: "" })) }
  );
  const texte = html
    .replace(/<\/p>\s*(?=<\/t[dh]>)/g, "")
    .replace(/<\/t[dh]>\s*(?=<t[dh])/g, " | ")
    .replace(/<br\s*\/?>|<\/(?:p|h[1-6]|li|tr|table)>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, nom: string) => ENTITES[nom]!);
  const lignes = texte
    .split("\n")
    .filter((ligne) => ligne.trim())
    .map((ligne) => ({ texte: ligne, confiance: null }));
  if (lignes.length === 0) throw new Error("Aucun texte dans le document Word");
  return {
    format: "docx",
    pages: [{ numero: 1, methode: "texte_natif", lignes }],
    signatureElectronique: false,
    avertissements: /<img/.test(html)
      ? ["Les images contenues dans ce fichier Word n'ont pas été lues."]
      : [],
  };
}
