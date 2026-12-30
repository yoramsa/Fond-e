import { champDefinition, pieceDefinition, type ChampCle, type PieceCode } from "../pieces";
import { sirenValide, forme } from "../valeurs";
import { SOURCES, type RegleMeta } from "./types";

/*
 * Contrôles d'une pièce prise seule. Un contrôle ne refuse jamais un document :
 * il dit ce qui est conforme et ce qu'une personne doit regarder.
 */
export type StatutControle = "conforme" | "a_verifier" | "ecart";
export type ResultatControle = { statut: StatutControle; explication: string } | null;

/** Ce qu'un contrôle sait d'une pièce, corrections du cabinet comprises. */
export type PieceControlee = {
  type: PieceCode;
  certitude: "elevee" | "moyenne";
  origine: "locale" | "ia" | "cabinet";
  confiancePages: (number | null)[];
  mrzValide: boolean | null;
  signature: "electronique" | "oui" | "non" | "inconnue";
  valeur: (cle: ChampCle) => string | null;
  /** Champs lus avec un doute : plusieurs valeurs, ou OCR peu sûr. */
  douteux: { cle: ChampCle; motif: string }[];
};

export type RegleControle = RegleMeta & {
  pieces: readonly PieceCode[] | "toutes";
  verifier: (piece: PieceControlee, aujourdhui: string) => ResultatControle;
};

const CONFIANCE_PAGE_MIN = 75;
export const CONFIANCE_VALEUR_MIN = 80;
export const MOIS_DOMICILE = 3;
export const PROLONGATION_CNI = { debut: "2014-01-01", fin: "2023-12-31", annees: 5 };

function dateFr(iso: string): string {
  return iso.split("-").reverse().join("/");
}

/** Même jour, `mois` mois plus tôt, ramené à la fin du mois si besoin. */
function moisAvant(iso: string, mois: number): string {
  const [annee, m, jour] = iso.split("-").map(Number) as [number, number, number];
  const dernier = new Date(Date.UTC(annee, m - mois, 0)).getUTCDate();
  return new Date(Date.UTC(annee, m - 1 - mois, Math.min(jour, dernier))).toISOString().slice(0, 10);
}

function date(piece: PieceControlee, cle: ChampCle): string | null {
  const valeur = piece.valeur(cle);
  return valeur ? forme("date", valeur) : null;
}

const meta = (
  id: string,
  titre: string,
  description: string,
  source: RegleMeta["source"],
  version = 1
): RegleMeta => ({ id: `CTL-${id}`, version, titre, description, source, validation: "a_valider" });

export const REGLES_CONTROLE: readonly RegleControle[] = [
  {
    ...meta(
      "TYPE",
      "Type de la pièce",
      "Demande confirmation si les indices ne suffisent pas à être certain du type, ou si le type vient d'une lecture par IA.",
      { texte: "Règle interne : validation humaine en cas de doute" },
      2
    ),
    pieces: "toutes",
    verifier: ({ certitude, origine }) => {
      if (origine === "cabinet") return { statut: "conforme", explication: "Type indiqué par une personne." };
      if (origine === "ia") return { statut: "a_verifier", explication: "Type proposé par une IA, à confirmer." };
      return certitude === "elevee"
        ? { statut: "conforme", explication: "Type reconnu sans ambiguïté." }
        : { statut: "a_verifier", explication: "Type probable, à confirmer." };
    },
  },
  {
    ...meta(
      "LISIBILITE",
      "Lisibilité",
      `Signale une page dont la reconnaissance de caractères a une confiance moyenne sous ${CONFIANCE_PAGE_MIN} %. Un texte natif est toujours lisible.`,
      { texte: "Seuil mesuré par Légalgo sur des documents fictifs" }
    ),
    pieces: "toutes",
    verifier: ({ confiancePages, origine }) => {
      if (origine === "cabinet" || confiancePages.length === 0) return null;
      const lues = confiancePages.filter((confiance) => confiance !== null);
      if (lues.length === 0) return { statut: "conforme", explication: "Texte lu directement dans le fichier." };
      const pire = Math.min(...lues);
      return pire < CONFIANCE_PAGE_MIN
        ? { statut: "a_verifier", explication: `Page difficile à lire (${pire} % de confiance).` }
        : { statut: "conforme", explication: `Scan ou photo lisible (${pire} % de confiance au minimum).` };
    },
  },
  {
    ...meta(
      "COMPLETUDE",
      "Informations indispensables",
      "Signale les informations indispensables de la pièce qui n'ont pas été trouvées.",
      SOURCES.usage
    ),
    pieces: "toutes",
    verifier: (piece) => {
      const { indispensables } = pieceDefinition(piece.type);
      if (indispensables.length === 0) return null;
      const absentes = indispensables.filter((cle) => piece.valeur(cle) === null);
      return absentes.length === 0
        ? { statut: "conforme", explication: "Toutes les informations indispensables ont été trouvées." }
        : {
            statut: "a_verifier",
            explication: `Non trouvé : ${absentes.map((cle) => champDefinition(cle).label.toLowerCase()).join(", ")}.`,
          };
    },
  },
  {
    ...meta(
      "VALEURS",
      "Valeurs lues avec certitude",
      `Signale une valeur lue sous ${CONFIANCE_VALEUR_MIN} % de confiance, mots voisins compris, une date ou un nombre retenu alors qu'un autre est mal lu dans le document, plusieurs valeurs différentes pour la même information, ou un montant écrit différemment en lettres et en chiffres.`,
      { texte: "Règle interne : validation humaine en cas de doute" },
      2
    ),
    pieces: "toutes",
    verifier: ({ douteux, origine }) => {
      if (origine === "cabinet") return null;
      return douteux.length === 0
        ? { statut: "conforme", explication: "Aucune valeur douteuse." }
        : {
            statut: "a_verifier",
            explication: douteux
              .map(({ cle, motif }) => `${champDefinition(cle).label} : ${motif}`)
              .join(" ; "),
          };
    },
  },
  {
    ...meta(
      "SIGNATURE",
      "Signature",
      "Une signature électronique est détectée dans le PDF, sans vérifier son certificat. Une signature manuscrite ne peut pas être constatée par le moteur : une personne répond.",
      SOURCES.bpifrance,
      3
    ),
    pieces: ["statuts", "liste_souscripteurs", "declaration_non_condamnation", "acte_nomination", "procuration", "liste_beneficiaires_effectifs", "rapport_commissaire_apports", "lettre_mission"],
    verifier: ({ signature }) => {
      switch (signature) {
        case "electronique":
          return { statut: "conforme", explication: "Signature électronique présente dans le fichier (certificat non vérifié)." };
        case "oui":
          return { statut: "conforme", explication: "Signature constatée par une personne." };
        case "non":
          return { statut: "conforme", explication: "Pas encore signé. Ce n'est pas une anomalie : la signature viendra à son étape." };
        case "inconnue":
          return { statut: "a_verifier", explication: "Ce document est-il signé ?" };
      }
    },
  },
  {
    ...meta(
      "IDENTITE-VALIDITE",
      "Validité de la pièce d'identité",
      "Compare la date d'expiration au jour même. Une carte d'identité expirée entre 2014 et 2023 a pu être prolongée de cinq ans si son titulaire était majeur : une personne tranche.",
      SOURCES.cni
    ),
    pieces: ["piece_identite"],
    verifier: (piece, aujourdhui) => {
      const expiration = date(piece, "date_expiration");
      if (!expiration) return null;
      if (expiration >= aujourdhui) {
        return { statut: "conforme", explication: `Valable jusqu'au ${dateFr(expiration)}.` };
      }
      const prolongee = `${Number(expiration.slice(0, 4)) + PROLONGATION_CNI.annees}${expiration.slice(4)}`;
      const carte = /carte|identity card/i.test(piece.valeur("nature") ?? "carte");
      if (carte && expiration >= PROLONGATION_CNI.debut && expiration <= PROLONGATION_CNI.fin && prolongee >= aujourdhui) {
        return {
          statut: "a_verifier",
          explication: `Date imprimée dépassée (${dateFr(expiration)}), mais validité peut-être prolongée jusqu'au ${dateFr(prolongee)}.`,
        };
      }
      return { statut: "ecart", explication: `Expirée depuis le ${dateFr(expiration)}.` };
    },
  },
  {
    ...meta(
      "MRZ",
      "Clés de contrôle de la pièce d'identité",
      "Recalcule les clés de contrôle des dates dans la bande de lecture optique. Le nom n'a pas de clé : il est comparé au texte imprimé.",
      SOURCES.icao
    ),
    pieces: ["piece_identite"],
    verifier: ({ mrzValide, origine }) => {
      if (origine === "cabinet") return null;
      if (mrzValide === null) {
        return { statut: "conforme", explication: "Bande de lecture optique non lue : informations prises dans le texte imprimé." };
      }
      return mrzValide
        ? { statut: "conforme", explication: "Clés de contrôle des dates exactes." }
        : { statut: "a_verifier", explication: "Clés de contrôle des dates inexactes : comparez-les avec le document." };
    },
  },
  {
    ...meta(
      "DOMICILE-ANCIENNETE",
      "Ancienneté du justificatif de domicile",
      `Le justificatif doit dater de moins de ${MOIS_DOMICILE} mois.`,
      SOURCES.domicile
    ),
    pieces: ["justificatif_domicile"],
    verifier: (piece, aujourdhui) => {
      const emission = date(piece, "date_document");
      if (!emission || /imposition|impot|fonciere/i.test(piece.valeur("nature") ?? "")) return null;
      if (emission > aujourdhui) return { statut: "a_verifier", explication: `Date dans le futur : ${dateFr(emission)}.` };
      return emission >= moisAvant(aujourdhui, MOIS_DOMICILE)
        ? { statut: "conforme", explication: `Daté du ${dateFr(emission)}, moins de ${MOIS_DOMICILE} mois.` }
        : { statut: "ecart", explication: `Daté du ${dateFr(emission)}, plus de ${MOIS_DOMICILE} mois.` };
    },
  },
  {
    ...meta(
      "DOMICILE-NATURE",
      "Nature du justificatif de domicile",
      "Une facture de téléphone mobile est souvent refusée comme justificatif.",
      SOURCES.domicile
    ),
    pieces: ["justificatif_domicile"],
    verifier: (piece) =>
      /mobile/i.test(piece.valeur("nature") ?? "")
        ? { statut: "a_verifier", explication: "Facture de téléphone mobile, souvent refusée." }
        : null,
  },
  {
    ...meta(
      "CAPITAL",
      "Cohérence du capital",
      "Vérifie que le nombre d'actions multiplié par leur valeur donne le capital.",
      { texte: "Calcul arithmétique" }
    ),
    pieces: ["statuts"],
    verifier: (piece) => {
      const [capital, nominale, actions] = (["capital", "valeur_nominale", "nombre_actions"] as const).map(
        (cle) => {
          const valeur = piece.valeur(cle);
          return valeur ? Number(forme(champDefinition(cle).type, valeur)) : null;
        }
      );
      if (!capital || !nominale || !actions) return null;
      const calcul = `${piece.valeur("nombre_actions")} × ${piece.valeur("valeur_nominale")}`;
      return actions * nominale === capital
        ? { statut: "conforme", explication: `${calcul} = ${piece.valeur("capital")}.` }
        : { statut: "ecart", explication: `${calcul} ne donne pas ${piece.valeur("capital")}.` };
    },
  },
  {
    ...meta("SIREN", "Numéro SIREN", "Vérifie la clé de contrôle du numéro SIREN.", SOURCES.siren),
    pieces: ["extrait_kbis"],
    verifier: (piece) => {
      const siren = piece.valeur("siren");
      if (!siren) return null;
      return sirenValide(siren.replace(/\D/g, ""))
        ? { statut: "conforme", explication: "Numéro bien formé." }
        : { statut: "ecart", explication: "Numéro mal lu ou inexact : sa clé de contrôle est fausse." };
    },
  },
];
