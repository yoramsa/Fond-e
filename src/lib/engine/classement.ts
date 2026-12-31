import { enEcart, type DocumentEvalue, type EvaluationDossier } from "./evaluation";
import { formalite } from "./formalites";
import type { Information } from "./informations";
import { estUtilisable } from "./informations";
import type { ChampCle, PieceCode } from "./pieces";

/** Où en est un document, pour qui consulte le dossier sans y travailler. */
export const ETATS_DOCUMENT = {
  lecture: "Lecture en cours",
  verification: "En vérification",
  valide: "Vérifié",
  a_remplacer: "À remplacer",
  remplace: "Remplacé",
  ecarte: "Sans rapport",
} as const;
export type EtatDocument = keyof typeof ETATS_DOCUMENT;

export type DocumentClasse = {
  etat: EtatDocument;
  type: PieceCode | null;
  libelle: string | null;
  /** Place parmi les documents du même type dans ce dossier, du plus ancien au plus récent. */
  rang: number;
  exemplaires: number;
};

function etatDocument(document: DocumentEvalue, evaluation: EvaluationDossier, acceptes: ReadonlyMap<string, readonly string[]>): EtatDocument {
  if (document.ecarte) return "ecarte";
  if (document.lecture === "en_cours" || document.lecture === "a_lire") return "lecture";
  if (document.pieces.length === 0) return "verification";
  const douteuses = document.pieces.filter(({ aVerifier }) => aVerifier.length > 0);
  if (douteuses.length === 0) return "valide";
  // Une autre pièce, sans doute celle-là, tient déjà ce rôle dans le dossier.
  const remplacees = douteuses.every(({ type }) => {
    const roles = evaluation.attentes.filter(({ code }) => acceptes.get(code)?.includes(type));
    return roles.length > 0 && roles.every(({ statut }) => statut === "trouvee");
  });
  if (remplacees) return "remplace";
  return douteuses.some(enEcart) ? "a_remplacer" : "verification";
}

/** Type, état et rang de chaque document. `evaluation.documents` va du plus récent au plus ancien. */
export function classerDocuments(formalityType: string, evaluation: EvaluationDossier): Record<string, DocumentClasse> {
  const acceptes = new Map(formalite(formalityType)?.attentes.map(({ code, accepte }) => [code, accepte as readonly string[]]));
  const parType = new Map<PieceCode, string[]>();
  for (const { id, ecarte, pieces } of evaluation.documents) {
    const type = pieces[0]?.type;
    if (type && !ecarte) parType.set(type, [id, ...(parType.get(type) ?? [])]);
  }
  return Object.fromEntries(
    evaluation.documents.map((document) => {
      const type = document.ecarte ? null : (document.pieces[0]?.type ?? null);
      const memes = type ? parType.get(type)! : [document.id];
      return [
        document.id,
        {
          etat: etatDocument(document, evaluation, acceptes),
          type,
          libelle: type ? [...new Set(document.pieces.map(({ label }) => label))].join(", ") : null,
          rang: memes.indexOf(document.id) + 1,
          exemplaires: memes.length,
        },
      ];
    })
  );
}

export type Trait = { valeur: string; source: string };
export type Identite = Partial<Record<"denomination" | "forme" | "siren" | "siege" | "capital" | "president" | "cloture", Trait>>;

/** Origine d'une information lue sur le Kbis accepté, qui prouve que la société existe. */
export const SOURCE_KBIS = "Kbis";

/** Pièces qui parlent de la société créée, de la plus sûre à la moins sûre. Retenues seulement sans doute ouvert. */
const PREUVES = [
  { attente: "kbis", piece: "extrait_kbis", source: SOURCE_KBIS },
  { attente: "statuts_signes", piece: "statuts", source: "Statuts signés" },
  { attente: "projet_statuts", piece: "statuts", source: "Projet de statuts" },
] as const;
const DECLARATIONS = { denomination: "denomination", siege: "siege_adresse", capital: "capital", cloture: "cloture" } as const;
const ORIGINES: Record<Information["origine"], string> = { client: "Réponse du client", cabinet: "Votre réponse", equipe: "Relevé par Légalgo" };

/** Ce que le dossier établit sur la société, avec l'origine de chaque information. Rien n'est déduit. */
export function identiteSociete(
  { formality_type, informations = [] }: { formality_type: string; informations?: readonly Information[] },
  evaluation: EvaluationDossier
): Identite {
  const lire = (cle: ChampCle): Trait | undefined => {
    for (const { attente, piece, source } of PREUVES) {
      const retenu = evaluation.attentes.find(({ code }) => code === attente)?.documentId;
      const valeur = evaluation.documents
        .find(({ id }) => id === retenu)
        ?.pieces.find(({ type, aVerifier }) => type === piece && aVerifier.length === 0)
        ?.champs.find((champ) => champ.cle === cle)?.valeur;
      if (valeur) return { valeur, source };
    }
    return undefined;
  };
  const declarer = (code: string): Trait | undefined => {
    const reponse = informations.find((information) => information.code === code);
    return reponse && estUtilisable(reponse) ? { valeur: reponse.valeur, source: ORIGINES[reponse.origine] } : undefined;
  };
  const siren = lire("siren");
  const forme = formalite(formality_type)?.forme;
  return Object.fromEntries(
    Object.entries({
      denomination: lire("denomination") ?? declarer(DECLARATIONS.denomination),
      forme: forme ? { valeur: forme, source: "Formalité confiée" } : undefined,
      siren: siren && { ...siren, valeur: siren.valeur.replace(/\s/g, "") },
      siege: lire("siege") ?? declarer(DECLARATIONS.siege),
      capital: lire("capital") ?? declarer(DECLARATIONS.capital),
      president: lire("president"),
      cloture: declarer(DECLARATIONS.cloture),
    }).filter(([, trait]) => trait !== undefined)
  );
}
