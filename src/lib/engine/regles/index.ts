import { createHash } from "node:crypto";
import { CATEGORIES, FORMALITES } from "../formalites";
import type { InformationDefinition } from "../informations";
import { CHAMPS, pieceDefinition, type PieceCode } from "../pieces";
import { REGLES_COMPARAISON, type Origine } from "./comparaisons";
import { REGLES_CONTROLE } from "./controles";
import { REGLES_EXTRACTION } from "./informations";
import { REGLES_RECONNAISSANCE, SEUIL_CERTAIN, SEUIL_POSSIBLE } from "./reconnaissance";
import { SOURCES, type RegleMeta } from "./types";
import verrou from "./verrou.json";

/**
 * Registre de toutes les règles du moteur, dans une forme lisible. `verrou.json`
 * garde l'empreinte de chaque version publiée : une règle modifiée sans changer
 * de version est détectée par `npm test` et signalée dans la console.
 */
export const FAMILLES = {
  attente: "Documents attendus",
  demande: "Informations à demander",
  reconnaissance: "Reconnaissance des pièces",
  information: "Lecture des informations",
  controle: "Contrôles d'une pièce",
  comparaison: "Comparaisons entre pièces",
} as const;
export type Famille = keyof typeof FAMILLES;

export type RegleDecrite = RegleMeta & {
  famille: Famille;
  /** Pièces ou formalité concernées. */
  portee: string;
  /** Le contenu exact de la règle, ligne par ligne. */
  details: { libelle: string; valeur?: string; motif?: string }[];
  /** Code exécuté par la règle, vérifié par `npm test` seulement. */
  code?: string;
  exemple?: { texte: string; piece: PieceCode };
};

const AUTRES_SOURCES = { dossier: "Saisie du cabinet", reponse: "Réponse reçue" } as const;
const label = (piece: Origine) =>
  piece === "dossier" || piece === "reponse" ? AUTRES_SOURCES[piece] : pieceDefinition(piece).label;

const TYPES_REPONSE: Record<InformationDefinition["type"], string> = {
  texte: "Texte court", texte_long: "Texte libre", choix: "Choix dans une liste", montant: "Montant", date: "Date",
  entier: "Nombre", nom: "Nom et prénoms", adresse: "Adresse", oui_non: "Oui ou non", siren: "Numéro SIREN",
};

function decrire(): RegleDecrite[] {
  return [
    ...FORMALITES.flatMap((formalite) =>
      formalite.attentes.map((a): RegleDecrite => ({
        ...base(a),
        famille: "attente",
        portee: formalite.label,
        details: [
          { libelle: "Catégorie", valeur: CATEGORIES[a.categorie].label },
          { libelle: "Pièces acceptées", valeur: a.accepte.map(label).join(", ") },
          { libelle: "Quand", valeur: a.quand },
          { libelle: "Qui", valeur: a.qui },
          ...(a.signee ? [{ libelle: "Signature", valeur: "Exigée" }] : []),
          ...(a.apres
            ? [{
                libelle: "Après",
                valeur: a.apres
                  .map((code) => formalite.attentes.find((x) => x.code === code)?.label ?? code)
                  .join(", "),
              }]
            : []),
          ...(a.condition
            ? [{
                libelle: "Condition",
                valeur: `${a.condition.question} ${a.condition.deduire ? "Déduite des pièces si possible, sinon posée à l'équipe Légalgo." : "Toujours posée à l'équipe Légalgo."}`,
              }]
            : []),
        ],
        code: a.condition?.deduire?.toString(),
      }))
    ),
    ...FORMALITES.flatMap((formalite) =>
      formalite.informations.map((i): RegleDecrite => ({
        ...base(i),
        famille: "demande",
        portee: formalite.label,
        details: [
          { libelle: "Question", valeur: i.question },
          ...(i.aide ? [{ libelle: "Aide", valeur: i.aide }] : []),
          { libelle: "Réponse", valeur: i.choix ? i.choix.join(", ") : TYPES_REPONSE[i.type] },
          i.qui === "equipe"
            ? { libelle: "Renseignée par", valeur: "L'équipe Légalgo, en préparant les actes" }
            : { libelle: "Posée au", valeur: i.qui },
          ...(i.facultative ? [{ libelle: "Facultative", valeur: "Oui" }] : []),
          {
            libelle: "Déjà connue si",
            valeur:
              i.connue
                ?.map((s) => (s === "nom_du_dossier" ? "Nom saisi à l'ouverture du dossier" : `${label(s.piece)} : ${CHAMPS[s.champ].label}`))
                .join(", ") ?? "Jamais",
          },
        ],
      }))
    ),
    ...REGLES_RECONNAISSANCE.map((r): RegleDecrite => ({
      ...base(r),
      famille: "reconnaissance",
      portee: pieceDefinition(r.piece).label,
      details: r.indices.map((indice) => ({
        libelle: `${indice.libelle}${indice.zone ? " (en tête de page)" : ""}`,
        valeur: `${indice.poids > 0 ? "+" : ""}${indice.poids} points`,
        motif: indice.motif.source,
      })),
      exemple: { texte: r.exemple, piece: r.piece },
    })),
    ...REGLES_EXTRACTION.map((r): RegleDecrite => ({
      ...base(r),
      famille: "information",
      portee: r.pieces.map(label).join(", "),
      details: [
        { libelle: "Information", valeur: CHAMPS[r.champ].label },
        ...(r.valeur ? [{ libelle: "Valeur retenue", valeur: r.valeur }] : []),
        ...(r.choix === "derniere" ? [{ libelle: "Si plusieurs", valeur: "La dernière du document" }] : []),
        ...(r.unique ? [{ libelle: "Si plusieurs", valeur: "Signalées comme un doute" }] : []),
        ...r.motifs.map((motif, index) => ({
          libelle: `Formulation ${index + 1}`,
          motif: motif.source,
        })),
      ],
      code: r.rejet?.source,
    })),
    {
      id: "INF-MRZ",
      version: 1,
      titre: "Lire : bande de lecture optique",
      description: "Lit les deux ou trois lignes codées d'une pièce d'identité. Si les clés de contrôle des dates sont justes, la bande est rapprochée du texte imprimé : même valeur, elle est confirmée ; valeur différente, une personne tranche.",
      source: SOURCES.icao,
      validation: "a_valider",
      famille: "information",
      portee: label("piece_identite"),
      details: [{ libelle: "Formats", valeur: "Carte d'identité, passeport, titre de séjour" }],
    },
    ...REGLES_CONTROLE.map((r): RegleDecrite => ({
      ...base(r),
      famille: "controle",
      portee: r.pieces === "toutes" ? "Toutes les pièces" : r.pieces.map(label).join(", "),
      details: [],
      code: r.verifier.toString(),
    })),
    ...REGLES_COMPARAISON.map((r): RegleDecrite => ({
      ...base(r),
      famille: "comparaison",
      portee: r.sources.map(({ piece }) => label(piece)).join(", "),
      details: [{ libelle: "Référence", valeur: `La première présente : ${r.sources.map(({ piece }) => label(piece)).join(", puis ")}` }],
      code: r.comparer.toString(),
    })),
  ];
}

function base({ id, version, titre, description, source, validation }: RegleMeta): RegleMeta {
  return { id, version, titre, description, source, validation };
}

export const REGISTRE: readonly RegleDecrite[] = decrire();

export function sha(texte: string): string {
  return createHash("sha256").update(texte).digest("hex").slice(0, 16);
}

/** Empreinte du contenu visible d'une règle, identique avant et après compilation. */
export function empreinte({ code: _code, ...visible }: RegleDecrite): string {
  return sha(JSON.stringify(visible));
}

export type VersionPubliee = { version: number; date: string; motif: string; empreinte: string; code: string };
export const VERSIONS = verrou as Record<string, VersionPubliee[]>;

export function versionConforme(regle: RegleDecrite): boolean {
  const publiee = VERSIONS[regle.id]?.at(-1);
  return publiee?.version === regle.version && publiee.empreinte === empreinte(regle);
}

/** Change dès qu'une règle de lecture change : un document lu avant peut alors être relu. */
export const MOTEUR = sha(
  REGISTRE.filter(({ famille }) => famille === "reconnaissance" || famille === "information")
    .map(({ id, version }) => `${id}@${version}`)
    .concat(`seuils ${SEUIL_CERTAIN}/${SEUIL_POSSIBLE}`, "découpage 2")
    .join("\n")
).slice(0, 8);

/** Change dès qu'une règle change : le résumé d'un dossier est alors recalculé. */
export const EMPREINTE_REGLES = sha(REGISTRE.map(({ id, version }) => `${id}@${version}`).join("\n"));

const TITRES = new Map(REGISTRE.map((regle) => [regle.id, regle.titre]));
export function titreRegle(id: string): string {
  return TITRES.get(id) ?? id;
}
