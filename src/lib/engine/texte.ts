/**
 * Texte d'un document, tel que le moteur le reçoit : des pages, des lignes, et
 * la façon dont chaque page a été lue. Le moteur ne sait rien des fichiers.
 */
export type MethodeLecture = "texte_natif" | "ocr" | "ia";

export type LigneLue = {
  texte: string;
  /** Confiance de l'OCR de 0 à 100 ; null pour un texte natif, exact par nature. */
  confiance: number | null;
  /** La phrase continue sur la ligne suivante (simple retour à la ligne du paragraphe). */
  suite?: boolean;
  /** Confiance de l'OCR mot par mot, quand elle est connue. */
  mots?: { texte: string; confiance: number }[];
};

export type PageLue = { numero: number; methode: MethodeLecture; lignes: LigneLue[] };

export type TexteDocument = {
  format: "pdf" | "docx" | "image" | "heic";
  pages: PageLue[];
  signatureElectronique: boolean;
  avertissements: string[];
};

export type Position = {
  page: number;
  extrait: string;
  methode: MethodeLecture;
  confiance: number | null;
};

const REMPLACEMENTS: Record<string, string> = {
  "’": "'",
  "‘": "'",
  "`": "'",
  "´": "'",
  "“": '"',
  "”": '"',
  "«": '"',
  "»": '"',
  "–": "-",
  "—": "-",
  "‑": "-",
  "−": "-",
  "œ": "oe",
  "Œ": "oe",
  "æ": "ae",
  "•": " ",
};

function normaliserCaractere(caractere: string): string {
  const remplace = REMPLACEMENTS[caractere];
  if (remplace !== undefined) return remplace;
  if (/[^\S\n]/.test(caractere)) return " ";
  return caractere
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u00ad\u200b-\u200f]/g, "")
    .toLowerCase();
}

/** Minuscules, sans accents, espaces simples : la forme sur laquelle les règles s'écrivent. */
export function normaliser(texte: string): string {
  return new TexteIndexe([
    { numero: 1, methode: "texte_natif", lignes: [{ texte, confiance: null }] },
  ]).norme.trim();
}

/** Confiance des seuls mots qui portent la valeur, pas de toute la ligne. */
function confiancesEntre(ligne: LigneLue, de: number, a: number): number[] {
  let curseur = 0;
  const retenues = (ligne.mots ?? []).flatMap(({ texte, confiance }) => {
    const debut = ligne.texte.indexOf(texte, curseur);
    if (debut < 0) return [];
    curseur = debut + texte.length;
    return debut <= a && curseur > de ? [confiance] : [];
  });
  return retenues.length > 0 ? retenues : [ligne.confiance!];
}

/** Dans un motif, une espace écrite hors crochets accepte aussi un retour à la ligne. */
function compiler(motif: RegExp): RegExp {
  const connu = COMPILES.get(motif);
  if (connu) return connu;
  let source = "";
  let dansClasse = false;
  for (let i = 0; i < motif.source.length; i += 1) {
    const c = motif.source[i]!;
    if (c === "\\") {
      source += c + (motif.source[i + 1] ?? "");
      i += 1;
      continue;
    }
    if (c === "[") dansClasse = true;
    if (c === "]") dansClasse = false;
    source += c === " " && !dansClasse ? "\\s" : c;
  }
  const compile = new RegExp(source, [...new Set([...motif.flags, "g", "d"])].join(""));
  COMPILES.set(motif, compile);
  return compile;
}
const COMPILES = new WeakMap<RegExp, RegExp>();

export type Occurrence = { debut: number; fin: number; valeur: string };

/**
 * Texte normalisé qui sait revenir à l'original : chaque caractère garde sa
 * place d'origine, donc chaque information peut citer sa page et sa ligne.
 */
export class TexteIndexe {
  readonly norme: string;
  private readonly original: string;
  private readonly source: number[] = [];
  private readonly lignes: { debut: number; page: PageLue; ligne: LigneLue }[] = [];

  constructor(pages: readonly PageLue[]) {
    let original = "";
    for (const page of pages) {
      for (const ligne of page.lignes) {
        this.lignes.push({ debut: original.length, page, ligne });
        // Une ligne de bande de lecture optique est toujours complète.
        original += ligne.texte + (ligne.suite && !ligne.texte.includes("<<") ? " " : "\n");
      }
    }
    this.original = original;

    let norme = "";
    for (let index = 0; index < original.length; index += 1) {
      for (const caractere of normaliserCaractere(original[index]!)) {
        if (caractere === " " && (norme === "" || /[ \n]$/.test(norme.slice(-1)))) continue;
        norme += caractere;
        this.source.push(index);
      }
    }
    this.norme = norme;
  }

  /** Toutes les occurrences d'un motif ; la valeur est le groupe `v`, sinon le motif entier. */
  chercher(motif: RegExp): Occurrence[] {
    return [...this.norme.matchAll(compiler(motif))].map((trouve) => {
      const [debut, fin] = trouve.indices?.groups?.v ?? trouve.indices?.[0] ?? [trouve.index, trouve.index];
      return { debut, fin, valeur: this.originalEntre(debut, fin) };
    });
  }

  /** Ce qui précède une valeur, pour la recouper avec son écriture en lettres. */
  avant({ debut }: Occurrence, longueur: number): string {
    return this.norme.slice(Math.max(0, debut - longueur), debut);
  }

  position({ debut, fin }: Occurrence): Position {
    const premiere = this.ligneA(this.source[debut] ?? 0);
    const derniere = this.ligneA(this.source[Math.max(debut, fin - 1)] ?? 0);
    const lignes = this.lignes.slice(premiere, derniere + 1);
    const { page } = lignes[0]!;
    const [de, a] = [this.source[debut] ?? 0, this.source[Math.max(debut, fin - 1)] ?? 0];
    const confiances = lignes.flatMap(({ ligne, debut: origine }) =>
      ligne.confiance === null ? [] : confiancesEntre(ligne, de - origine, a - origine)
    );
    return {
      page: page.numero,
      methode: page.methode,
      confiance: confiances.length > 0 ? Math.round(Math.min(...confiances)) : null,
      extrait: lignes
        .map(({ ligne }) => ligne.texte.trim())
        .join(" ")
        .slice(0, 220),
    };
  }

  private originalEntre(debut: number, fin: number): string {
    if (fin <= debut) return "";
    return this.original.slice(this.source[debut]!, this.source[fin - 1]! + 1);
  }

  private ligneA(index: number): number {
    let bas = 0;
    let haut = this.lignes.length - 1;
    while (bas < haut) {
      const milieu = Math.ceil((bas + haut) / 2);
      if (this.lignes[milieu]!.debut <= index) bas = milieu;
      else haut = milieu - 1;
    }
    return bas;
  }
}
