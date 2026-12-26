import type { Faits } from "./formalites";
import type { ChampCle, PieceCode } from "./pieces";
import type { RegleMeta } from "./regles/types";
import { forme, presenter, type TypeValeur } from "./valeurs";

/**
 * Informations à demander quand aucune pièce ne les donne. Une réponse est une déclaration :
 * elle ne remplace jamais une pièce, et une différence avec une pièce remonte à l'équipe.
 */
export type InformationDefinition = RegleMeta & {
  code: string;
  /** Question posée, dans les mots du destinataire. */
  question: string;
  aide?: string;
  type: TypeValeur | "choix" | "texte_long";
  choix?: readonly string[];
  /** Qui est le mieux placé pour répondre. « equipe » : renseignée en rédigeant les actes, jamais demandée au dehors. */
  qui: "client" | "cabinet" | "equipe";
  /** Peut rester sans réponse : jamais comptée comme manquante. */
  facultative?: true;
  /** Déjà connue si l'une de ces pièces, ou la saisie d'ouverture du dossier, la donne. */
  connue?: readonly ({ piece: PieceCode; champ: ChampCle } | "nom_du_dossier")[];
};

/** Réponse enregistrée. `origine` : qui l'a donnée. */
export type Information = {
  code: string;
  valeur: string;
  origine: "client" | "cabinet" | "equipe";
  updated_at: string;
};

/** Réponses communes à toutes les questions. */
export const NE_SAIT_PAS = "Ne sait pas";
export const SANS_OBJET = "Sans objet";

export const estIncertaine = ({ valeur }: Pick<Information, "valeur">) => valeur === NE_SAIT_PAS;
export const estUtilisable = ({ valeur }: Pick<Information, "valeur">) =>
  valeur !== NE_SAIT_PAS && valeur !== SANS_OBJET;

const CONSIGNES: Partial<Record<InformationDefinition["type"], string>> = {
  montant: "Indiquez un montant en euros, par exemple 1 000.",
  date: "Indiquez une date complète, par exemple 31/12/2027.",
  entier: "Indiquez un nombre.",
  adresse: "Indiquez une adresse complète.",
  nom: "Indiquez le nom et le prénom.",
};

/** Vérifie une réponse et la met en forme. Une réponse mal formée est refusée, jamais devinée. */
export function lireReponse(
  definition: Pick<InformationDefinition, "type" | "choix"> | null,
  brut: string
): { valeur: string } | { erreur: string } {
  const valeur = brut.trim();
  if (!valeur) return { erreur: "Réponse vide." };
  if (valeur.length > 2000) return { erreur: "Réponse trop longue (2 000 caractères maximum)." };
  if (valeur === NE_SAIT_PAS || valeur === SANS_OBJET || !definition || definition.type === "texte_long") return { valeur };
  if (definition.type === "choix") {
    return definition.choix?.includes(valeur) ? { valeur } : { erreur: "Choisissez une réponse de la liste." };
  }
  if (forme(definition.type, valeur) === null) {
    return { erreur: CONSIGNES[definition.type] ?? "Réponse non valable." };
  }
  return { valeur: presenter(definition.type, valeur) };
}

/** Valeur donnée par une pièce, si elle existe. */
export function dejaLue(definition: InformationDefinition, faits: Faits): string | null {
  for (const source of definition.connue ?? []) {
    const valeur = source === "nom_du_dossier" ? faits.denomination : faits.valeur(source.piece, source.champ);
    if (valeur) return valeur;
  }
  return null;
}
