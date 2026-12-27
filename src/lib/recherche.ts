/** Même règle que `public.simplifier` dans la base : ni accents, ni majuscules. */
const simplifier = (texte: string): string => texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'").toLowerCase();

/** Les mots d'une recherche. Chacun doit être présent, dans n'importe quel ordre. */
export const motsDe = (recherche: string | undefined): string[] => simplifier(recherche ?? "").split(/\s+/).filter(Boolean).slice(0, 6);

/** Motif `ilike` qui prend le mot tel quel, signes spéciaux compris. */
export const contient = (mot: string): string => `%${mot.replace(/[%_\\]/g, "\\$&")}%`;
