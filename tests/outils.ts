import type { TexteDocument } from "../src/lib/engine/texte";

const ENTITES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&amp;": "&", "&nbsp;": " " };

/** Un texte simple, tel que la lecture d'un PDF natif le donnerait. */
export function enTexte(...pages: string[]): TexteDocument {
  return {
    format: "pdf",
    signatureElectronique: false,
    avertissements: [],
    pages: pages.map((page, index) => ({
      numero: index + 1,
      methode: "texte_natif",
      lignes: page.split("\n").map((texte) => ({ texte, confiance: null })),
    })),
  };
}

/** Le texte d'un document fictif, sans passer par un fichier. */
export function htmlEnTexte(html: string): TexteDocument {
  const pages = html.split(/<div style="page-break-before:always"><\/div>/).map((page) =>
    page
      .replace(/<svg.*?<\/svg>/gs, "")
      .replace(/<\/td>\s*<td[^>]*>/g, " | ")
      .replace(/<(?:br|\/p|\/h\d|\/tr|\/div|\/pre|\/li)[^>]*>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&\w+;/g, (entite) => ENTITES[entite] ?? entite)
  );
  return enTexte(...pages);
}
