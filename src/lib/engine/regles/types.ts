import type { ChampCle, PieceCode } from "../pieces";

export type Source = { texte: string; url?: string };

/** Ce que toute règle doit dire d'elle-même, visible dans la console de supervision. */
export type RegleMeta = {
  id: string;
  /** À augmenter à chaque modification : `npm test` refuse un changement non versionné. */
  version: number;
  titre: string;
  description: string;
  source: Source;
  /** Une personne compétente a-t-elle validé la règle sur le fond ? */
  validation: "a_valider" | "validee";
};

export type Indice = {
  libelle: string;
  motif: RegExp;
  poids: number;
  /** « titre » : cherché seulement dans les premières lignes d'une page. */
  zone?: "titre";
};

export type RegleReconnaissance = RegleMeta & {
  piece: PieceCode;
  indices: readonly Indice[];
  /** Texte type que la règle doit reconnaître, rejoué dans la console. */
  exemple: string;
};

export type RegleExtraction = RegleMeta & {
  pieces: readonly PieceCode[];
  champ: ChampCle;
  /** Essayés dans l'ordre : le premier qui donne une valeur bien formée l'emporte. */
  motifs: readonly RegExp[];
  /** Valeurs manifestement hors sujet. */
  rejet?: RegExp;
  /** Valeur retenue quand un motif est trouvé, au lieu du texte lui-même. */
  valeur?: string;
  /** Quelle occurrence retenir si plusieurs conviennent. */
  choix?: "premiere" | "derniere";
  /** Signale plusieurs valeurs différentes dans la même pièce. */
  unique?: true;
};

export const SOURCES = {
  organigramme: { texte: "Organigramme de la création d'une SASU remis par l'expert-comptable" },
  parcours: { texte: "Liste de départ du parcours SASU établie avec l'organigramme, à corriger par l'expert-comptable" },
  modele_statuts: { texte: "Modèle de statuts de SASU fourni par l'équipe, provisoire tant qu'un professionnel ne l'a pas validé" },
  modele_actes: { texte: "Modèles d'actes rédigés par Légalgo, provisoires tant qu'un professionnel ne les a pas validés" },
  usage: { texte: "Rédaction usuelle de ce type de document, relevée par Légalgo" },
  infogreffe: {
    texte: "Infogreffe, guide des formalités, immatriculation d'une SAS (extraits)",
    url: "https://www.infogreffe.fr/guide-des-formalites/registre-du-commerce/immatriculation/societes-par-actions--sa--sas--sca--se-/immatriculation-d-une-societe-par-actions-simplifiee",
  },
  inpi: {
    texte: "INPI, créer sa SASU (extraits)",
    url: "https://www.inpi.fr/realiser-demarches/formalites-dentreprises/creer-sa-societe-par-actions-simplifiee-unipersonnelle-sasu",
  },
  annexe: {
    texte: "Code de commerce, annexe 1-1 du livre Ier, pièces justificatives (extraits)",
    url: "https://www.legifrance.gouv.fr/codes/id/LEGISCTA000020164966",
  },
  bpifrance: {
    texte: "Bpifrance Création, formalités de création d'une SA ou SAS (extraits)",
    url: "https://bpifrance-creation.fr/encyclopedie/formalites-creation-dune-entreprise/formalites-specifiques-a-creation-societes-0",
  },
  cni: {
    texte: "Ministère de l'Intérieur, durée de validité de la carte d'identité ; décret n° 2013-1188",
    url: "https://interieur.gouv.fr/Archives/Archives-des-actualites/2014-Actualites/Duree-de-validite-de-la-CNI",
  },
  liberation: {
    texte: "Code de commerce, articles L225-3 et L227-1, d'après des guides juridiques",
    url: "https://www.legalplace.fr/guides/liberation-capital-sas/",
  },
  apports: {
    texte: "Code de commerce, articles L227-1 et D227-3, d'après des guides juridiques",
    url: "https://www.lecoindesentrepreneurs.fr/dispense-de-commissaire-aux-apports-sas-sasu/",
  },
  domicile: {
    texte: "Guides pratiques de création de SASU (source secondaire)",
    url: "https://www.keobiz.fr/fiches-pratiques/creation-dentreprise/documents-a-fournir-sasu/",
  },
  icao: { texte: "OACI, document 9303 : clés de contrôle des bandes de lecture optique" },
  siren: { texte: "Clé de contrôle des numéros SIREN (algorithme de Luhn)" },
} as const satisfies Record<string, Source>;
