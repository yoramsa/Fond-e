import type { DossierBrut, EvaluationDossier } from "./evaluation";
import { cibleChamp } from "./evaluation";
import { estUtilisable } from "./informations";
import { REGLES_COMPARAISON } from "./regles/comparaisons";
import { rapprocher } from "./valeurs";

/**
 * Garder une valeur corrige toutes les autres sources du même fait, pas seulement celle qui est à l'écran :
 * une pièce déposée deux fois ou une réponse déjà utilisée dans les statuts relanceraient la même question.
 *
 * Seules ces règles attendent la même valeur partout. En regard : les réponses qui remplissent les statuts
 * sans être comparées elles-mêmes ; elles ne sont corrigées que si elles portent la valeur écartée.
 */
const MEME_VALEUR: Readonly<Record<string, readonly string[]>> = {
  "CMP-SIEGE": [],
  "CMP-DENOMINATION": [],
  "CMP-CAPITAL": [],
  "CMP-ACTIONS": [],
  "CMP-VERSEMENT": [],
  "CMP-PRESIDENT": ["president_nom", "associe_nom"],
  "CMP-ASSOCIE": ["associe_nom"],
  "CMP-NAISSANCE": ["president_naissance", "associe_naissance"],
};

type Dossier = Pick<DossierBrut, "informations"> & { documents: readonly { id: string; origine: string }[] };

export type PlanCorrection = {
  valeur: string;
  /** Informations mal lues : la lecture se corrige, le fichier ne change pas. */
  lectures: { documentId: string; cible: string; label: string }[];
  /** Réponses déclarées à remplacer. */
  reponses: string[];
  /** Projets rédigés par Légalgo : pas mal lus, mais à écarter puis à refaire. */
  statuts: string[];
  /** Sources dont l'équipe a déjà accepté la différence : elles gardent leur valeur. */
  acceptees: string[];
};

/** Les deux sources d'une comparaison, d'après sa cible : « comparaison:règle:source:source ». */
export const sourcesComparees = (cible: string): string[] => cible.split(":").slice(2);

/** Ce que corrige le choix du côté `cote`. `null` : la source d'en face ne peut pas être corrigée sans deviner. */
export function planifierCorrection(dossier: Dossier, { comparaisons, documents }: EvaluationDossier, cible: string, cote: 0 | 1): PlanCorrection | null {
  const affichee = comparaisons.find((comparaison) => comparaison.cible === cible);
  const regle = REGLES_COMPARAISON.find(({ id }) => id === affichee?.regle.id);
  const liees = regle && MEME_VALEUR[regle.id];
  if (!affichee || !regle || !liees) return null;

  const memeFait = comparaisons.filter((comparaison) => comparaison.regle.id === regle.id);
  const cles = sourcesComparees(cible);
  const acceptees = memeFait.filter((c) => c.leve && c !== affichee).map((c) => sourcesComparees(c.cible)[1]!);
  const elements = new Map(memeFait.flatMap((c) => sourcesComparees(c.cible).map((cle, i) => [cle, c.elements[i]!] as const)));
  const { valeur } = affichee.elements[cote];
  const plan: PlanCorrection = { valeur, lectures: [], reponses: [], statuts: [], acceptees };
  const ecartees: string[] = [];

  for (const [cle, element] of elements) {
    const enFace = cle === cles[1 - cote];
    if (cle === cles[cote] || (acceptees.includes(cle) && !enFace)) continue;
    if (rapprocher(regle.type, valeur, element.valeur) === "identique") continue;
    const document = documents.find(({ id }) => id === element.documentId);
    const piece = document?.pieces.find((p) => p.cle === element.champ?.piece);
    if (element.code !== null) {
      plan.reponses.push(element.code);
    } else if (document && piece && element.champ) {
      const deLegalgo =
        piece.type === "statuts" &&
        piece.champs.some((champ) => champ.cle === "projet" && champ.valeur === "oui") &&
        dossier.documents.find(({ id }) => id === document.id)?.origine === "equipe";
      if (deLegalgo) plan.statuts.push(document.id);
      else plan.lectures.push({ documentId: document.id, cible: cibleChamp(element.champ.piece, element.champ.cle), label: piece.label });
    } else if (enFace) {
      return null;
    } else {
      continue;
    }
    ecartees.push(element.valeur);
  }
  for (const information of dossier.informations ?? []) {
    if (!liees.includes(information.code) || !estUtilisable(information)) continue;
    if (ecartees.some((ecartee) => rapprocher(regle.type, ecartee, information.valeur) === "identique")) plan.reponses.push(information.code);
  }
  return plan;
}
