import { z } from "zod";
import { lireMrz } from "./mrz";
import { CHAMP_CLES, champDefinition, PIECE_CODES, pieceDefinition, type ChampCle, type PieceCode } from "./pieces";
import { CONFIANCE_VALEUR_MIN } from "./regles/controles";
import { REGLES_EXTRACTION } from "./regles/informations";
import {
  ECART_MINIMAL,
  REGLES_RECONNAISSANCE,
  SEUIL_CERTAIN,
  SEUIL_POSSIBLE,
} from "./regles/reconnaissance";
import type { RegleExtraction, RegleReconnaissance } from "./regles/types";
import { TexteIndexe, type Occurrence, type PageLue, type Position, type TexteDocument } from "./texte";
import { forme, nombreEnLettres, presenter, rapprocher } from "./valeurs";

/**
 * Le moteur de lecture : du texte vers des pièces et des informations, par
 * règles seulement. Le même texte donne toujours le même résultat, et chaque
 * résultat dit d'où il vient et quelle règle l'a produit.
 */
const RegleSchema = z.object({ id: z.string(), version: z.number() });
const PositionSchema = z.object({
  page: z.number(),
  extrait: z.string(),
  methode: z.enum(["texte_natif", "ocr", "ia"]),
  confiance: z.number().nullable(),
});

const ChampLuSchema = PositionSchema.extend({
  cle: z.enum(CHAMP_CLES),
  valeur: z.string(),
  regle: RegleSchema,
  /** Confirmée par la bande de lecture optique : clé de contrôle, ou même valeur que le texte imprimé. */
  certifiee: z.boolean().optional(),
  /** Autres valeurs trouvées pour la même information. */
  autres: z.array(z.string()),
  /** Retenue faute de mieux, alors qu'un autre nombre du document est mal lu. */
  fragile: z.boolean().optional(),
});

const PieceLueSchema = z.object({
  type: z.enum(PIECE_CODES),
  certitude: z.enum(["elevee", "moyenne"]),
  score: z.number(),
  pages: z.tuple([z.number(), z.number()]),
  regle: RegleSchema,
  indices: z.array(PositionSchema.extend({ libelle: z.string(), poids: z.number() })),
  champs: z.array(ChampLuSchema),
  /** Clés de contrôle de la bande de lecture optique ; null si elle n'a pas été lue. */
  mrzValide: z.boolean().nullable(),
});

export const AnalyseSchema = z.object({
  format: z.literal(2),
  moteur: z.string(),
  origine: z.enum(["locale", "ia"]),
  source: z.object({
    format: z.enum(["pdf", "docx", "image", "heic"]),
    pages: z.array(
      z.object({
        numero: z.number(),
        methode: z.enum(["texte_natif", "ocr", "ia"]),
        confiance: z.number().nullable(),
        caracteres: z.number(),
      })
    ),
    signatureElectronique: z.boolean(),
    avertissements: z.array(z.string()),
  }),
  pieces: z.array(PieceLueSchema),
  /** Types envisagés puis écartés, faute d'indices suffisants. */
  pistes: z.array(z.object({ type: z.enum(PIECE_CODES), score: z.number() })),
});

export type Analyse = z.infer<typeof AnalyseSchema>;
export type PieceLue = Analyse["pieces"][number];
export type ChampLu = z.infer<typeof ChampLuSchema>;

/** Le moteur n'a pas su conclure : seul cas où une aide extérieure peut être proposée. */
export function lectureIncertaine({ origine, pieces }: Analyse): boolean {
  return origine === "locale" && (pieces.length === 0 || pieces.some(({ certitude }) => certitude === "moyenne"));
}

/** Le texte envoyé au journal ne peut pas servir de preuve de parution, même si une personne le choisit. */
export function typeRefuse(analyse: Analyse | null, type: string | null): boolean {
  return (
    type === "attestation_annonce_legale" &&
    analyse !== null &&
    analyse.pieces.some((piece) => piece.type === "texte_annonce_legale" && piece.certitude === "elevee")
  );
}

const ARTICLES_SUIVIS = 10;
const LIGNES_TITRE = 14;
/** Au-delà, un bloc de texte est une phrase, pas un titre. */
const LONGUEUR_TITRE = 140;

type Evaluation = {
  regle: RegleReconnaissance;
  score: number;
  titre: boolean;
  indices: PieceLue["indices"];
};

/** Les titres possibles d'une page : ses premiers blocs, sans les paragraphes rédigés. */
function enTete(page: PageLue): PageLue {
  const blocs: PageLue["lignes"][] = [];
  for (const ligne of page.lignes.filter(({ texte }) => texte.trim()).slice(0, LIGNES_TITRE)) {
    const precedent = blocs.at(-1);
    if (precedent?.at(-1)?.suite) precedent.push(ligne);
    else blocs.push([ligne]);
  }
  const longueur = (bloc: PageLue["lignes"]) => bloc.reduce((total, { texte }) => total + texte.length, 0);
  return { ...page, lignes: blocs.filter((bloc) => longueur(bloc) <= (/\.\s*$/.test(bloc.at(-1)!.texte) ? LONGUEUR_TITRE / 2 : LONGUEUR_TITRE)).flat() };
}

/** Points obtenus par chaque type sur ces pages, du plus probable au moins probable. */
function noter(pages: readonly PageLue[]): Evaluation[] {
  const complet = new TexteIndexe(pages);
  const titres = new TexteIndexe(pages.map(enTete));
  return REGLES_RECONNAISSANCE.map((regle): Evaluation => {
    let score = 0;
    let titre = false;
    const indices = regle.indices.flatMap(({ libelle, motif, poids, zone }) => {
      const texte = zone === "titre" ? titres : complet;
      const [premiere] = texte.chercher(motif);
      if (!premiere) return [];
      score += poids;
      if (zone === "titre") titre = true;
      return [{ libelle, poids, ...texte.position(premiere) }];
    });
    return { regle, score: Math.max(0, Math.min(100, score)), titre, indices };
  }).sort((a, b) => b.score - a.score);
}

/** Les numéros des titres d'articles d'une page, dans l'ordre. */
const numerosArticles = (page: PageLue): number[] =>
  page.lignes.flatMap(({ texte }) => {
    const numero = /^\s*article\s+(\d{1,3})(?:er)?\b/i.exec(texte)?.[1];
    return numero ? [Number(numero)] : [];
  });

/** Avance dans la numérotation, sans jamais sauter un article. */
const prolonger = (dernier: number, numeros: readonly number[]) =>
  numeros.reduce((n, numero) => (numero === n + 1 ? numero : n), dernier);

/**
 * Découpe un fichier en pièces : une page qui porte le titre d'une autre pièce
 * en ouvre une nouvelle ; les pages sans titre prolongent la précédente.
 * Tant que la numérotation des articles continue plus loin, on est encore dans les statuts :
 * une phrase en haut de page n'y est pas un titre.
 */
function decouper(pages: readonly PageLue[]): PageLue[][] {
  const segments: { type: PieceCode | null; pages: PageLue[] }[] = [];
  const articles = pages.map(numerosArticles);
  let dernierArticle = 0;
  for (const [rang, page] of pages.entries()) {
    const enCours = segments.at(-1);
    if (enCours?.type === "statuts" && dernierArticle > 0) {
      const suite = articles.slice(rang).flat().some((numero) => numero === dernierArticle + 1);
      if (suite) {
        enCours.pages.push(page);
        dernierArticle = prolonger(dernierArticle, articles[rang]!);
        continue;
      }
    }
    const [meilleure] = noter([page]);
    const ouverture =
      // L'avis suit souvent sa propre attestation : seul, il se reconnaît sur l'ensemble du fichier.
      meilleure && meilleure.regle.piece !== "texte_annonce_legale" && meilleure.score >= SEUIL_POSSIBLE && (meilleure.titre || meilleure.regle.piece === "piece_identite")
        ? meilleure.regle.piece
        : null;
    const courant = segments.at(-1);
    if (!courant || (ouverture && courant.type && ouverture !== courant.type)) {
      segments.push({ type: ouverture, pages: [page] });
    } else {
      courant.pages.push(page);
      courant.type ??= ouverture;
    }
    dernierArticle = segments.at(-1)!.pages.length === 1 ? prolonger(0, articles[rang]!) : prolonger(dernierArticle, articles[rang]!);
  }
  return segments.map((segment) => segment.pages);
}

function extraireChamp(texte: TexteIndexe, regle: RegleExtraction): ChampLu | null {
  const { type } = champDefinition(regle.champ);
  for (const [rang, motif] of regle.motifs.entries()) {
    const trouvees = texte.chercher(motif).filter(({ valeur }) => {
      if (regle.valeur !== undefined) return true;
      const brut = valeur.trim();
      const normalisee = brut && forme(type, brut);
      return Boolean(normalisee) && !regle.rejet?.test(new TexteIndexe([ligneSeule(brut)]).norme);
    });
    const retenue: Occurrence | undefined =
      regle.choix === "derniere" ? trouvees.at(-1) : trouvees[0];
    if (!retenue) continue;

    const valeur = regle.valeur ?? nettoyer(retenue.valeur);
    const autres = regle.unique
      ? trouvees
          .map((occurrence) => nettoyer(occurrence.valeur))
          .filter((autre, index, toutes) =>
            rapprocher(type, valeur, autre) !== "identique" &&
            toutes.findIndex((x) => rapprocher(type, x, autre) === "identique") === index
          )
          .map((autre) => presenter(type, autre))
      : [];
    // « deux mille cinq cents (2 500) » : les lettres et les chiffres doivent dire la même chose.
    if (regle.valeur === undefined && (type === "montant" || type === "entier")) {
      const lettres = nombreEnLettres(texte.avant(retenue, 70));
      const ecrit = lettres === null ? null : presenter(type, String(lettres));
      if (ecrit !== null && rapprocher(type, valeur, ecrit) !== "identique") autres.unshift(ecrit);
    }
    const fragile =
      regle.valeur === undefined &&
      ["montant", "entier", "date"].includes(type) &&
      (rang > 0 || type === "date") &&
      texte.autreNombreMalLu(retenue, CONFIANCE_VALEUR_MIN, type === "date");
    return {
      cle: regle.champ,
      ...(fragile ? { fragile } : {}),
      valeur: presenter(type, valeur),
      ...texte.position(retenue),
      regle: { id: regle.id, version: regle.version },
      autres: autres.slice(0, 4),
    };
  }
  return null;
}

function ligneSeule(texte: string): PageLue {
  return { numero: 1, methode: "texte_natif", lignes: [{ texte, confiance: null }] };
}

function nettoyer(valeur: string): string {
  return valeur
    .replace(/\s+/g, " ")
    .replace(/^[\s"«»'“”:;,.-]+|[\s"«»“”:;,-]+$/g, "")
    .trim();
}

const REGLE_MRZ = { id: "INF-MRZ", version: 1 } as const;

function extraire(pages: readonly PageLue[], type: PieceCode): Pick<PieceLue, "champs" | "mrzValide"> {
  const texte = new TexteIndexe(pages);
  const trouves = new Map<ChampCle, ChampLu>();
  let mrzValide: boolean | null = null;

  if (type === "piece_identite") {
    const mrz = lireMrz(texte);
    if (mrz) {
      mrzValide = mrz.valide;
      const position: Position = texte.position(mrz.occurrence);
      const commun = { ...position, regle: REGLE_MRZ, autres: [] };
      trouves.set("mrz", { cle: "mrz", valeur: mrz.occurrence.valeur, ...commun, certifiee: mrz.valide });
      if (mrz.valide) {
        for (const [cle, valeur] of Object.entries(mrz.valeurs) as [ChampCle, string | undefined][]) {
          if (valeur) trouves.set(cle, { cle, valeur, ...commun, certifiee: cle.startsWith("date_") });
        }
      }
    }
  }

  for (const regle of REGLES_EXTRACTION) {
    if (!regle.pieces.includes(type)) continue;
    const present = trouves.get(regle.champ);
    if (present && present.regle.id !== REGLE_MRZ.id) continue;
    const lu = extraireChamp(texte, regle);
    if (!lu) continue;
    if (!present) {
      trouves.set(regle.champ, lu);
      continue;
    }
    const accord = rapprocher(champDefinition(regle.champ).type, present.valeur, lu.valeur);
    if (accord === "identique") {
      // Deux lectures indépendantes d'accord : on garde le texte imprimé, avec ses accents.
      trouves.set(regle.champ, { ...lu, certifiee: true });
    } else {
      // La bande optique et le texte imprimé se contredisent : une personne tranche.
      present.autres = [...present.autres, lu.valeur].slice(0, 4);
    }
  }

  return {
    mrzValide,
    champs: pieceDefinition(type).champs.flatMap((cle) => trouves.get(cle) ?? []),
  };
}

function confianceDePage(page: PageLue): number | null {
  const lignes = page.lignes.filter(({ confiance, texte }) => confiance !== null && texte.trim());
  const caracteres = lignes.reduce((total, { texte }) => total + texte.length, 0);
  if (caracteres === 0) return null;
  return Math.round(
    lignes.reduce((total, { texte, confiance }) => total + texte.length * confiance!, 0) / caracteres
  );
}

export function decrireSource(texte: TexteDocument): Analyse["source"] {
  return {
    format: texte.format,
    pages: texte.pages.map((page) => ({
      numero: page.numero,
      methode: page.methode,
      confiance: confianceDePage(page),
      caracteres: page.lignes.reduce((total, ligne) => total + ligne.texte.trim().length, 0),
    })),
    signatureElectronique: texte.signatureElectronique,
    avertissements: texte.avertissements,
  };
}

export function analyserTexte(texte: TexteDocument, moteur: string): Analyse {
  const pieces: PieceLue[] = [];
  const pistes = new Map<PieceCode, number>();

  for (const segment of decouper(texte.pages)) {
    const [premiere, seconde] = noter(segment);
    if (!premiere || premiere.score < SEUIL_POSSIBLE) {
      if (premiere && premiere.score > 0) {
        pistes.set(premiere.regle.piece, Math.max(premiere.score, pistes.get(premiere.regle.piece) ?? 0));
      }
      continue;
    }
    const type = premiere.regle.piece;
    const certaine =
      premiere.score >= SEUIL_CERTAIN &&
      (premiere.score - (seconde?.score ?? 0) >= ECART_MINIMAL ||
        // Des statuts longs parlent aussi de mandat, de décisions, de formalités : leurs articles suivis suffisent.
        (type === "statuts" && prolonger(0, segment.flatMap(numerosArticles)) >= ARTICLES_SUIVIS));
    pieces.push({
      type,
      certitude: certaine ? "elevee" : "moyenne",
      score: premiere.score,
      pages: [segment[0]!.numero, segment.at(-1)!.numero],
      regle: { id: premiere.regle.id, version: premiere.regle.version },
      indices: premiere.indices,
      ...extraire(segment, type),
    });
    if (seconde && !certaine && seconde.score >= SEUIL_POSSIBLE) pistes.set(seconde.regle.piece, seconde.score);
  }

  return {
    format: 2,
    moteur,
    origine: "locale",
    source: decrireSource(texte),
    pieces,
    pistes: [...pistes].map(([type, score]) => ({ type, score })),
  };
}

/** Extraction seule, quand le cabinet a lui-même indiqué le type du document. */
export function extrairePourType(texte: TexteDocument, type: PieceCode) {
  return extraire(texte.pages, type);
}
