import { CIBLE_HORS_SUJET, lireCible } from "./evaluation";
import { formalite } from "./formalites";
import { champDefinition, isPieceCode, pieceDefinition } from "./pieces";
import { titreRegle } from "./regles";

type Evenement = { event_type: string; message_human: string; detail: Record<string, unknown> | null };

/**
 * La base écrit le journal et n'y retient que des codes. Ici, on dit de quoi il s'agit en
 * clair, à l'affichage seulement : le texte enregistré reste celui de la base.
 */
export function precisionEvenement(evenement: Evenement, formalityType: string | null): string | null {
  const { event_type, detail } = evenement;
  if (event_type === "document_type_corrige") {
    return isPieceCode(detail?.type) ? pieceDefinition(detail.type).label : null;
  }
  if (event_type !== "verification_humaine" || typeof detail?.cible !== "string") return null;

  const { genre, champ } = lireCible(detail.cible);
  const [, objet = "", suite = ""] = detail.cible.split(":");
  switch (genre) {
    case "champ":
      return champ ? champDefinition(champ).label : null;
    case "condition":
      return (
        (formalityType && formalite(formalityType)?.attentes.find(({ code }) => code === objet)?.condition?.question) ||
        null
      );
    case "controle":
      if (detail.cible === CIBLE_HORS_SUJET) return "Document sans rapport avec la formalité";
      return objet === "reponse" ? "Réponse à une question libre, lue" : titreRegle(suite);
    case "comparaison":
      return titreRegle(objet);
    default:
      return null;
  }
}
