import { formalite } from "@/lib/engine/formalites";

/** Les sept étapes de l'organigramme, toutes suivies par le moteur. La facturation se fait hors de Légalgo. */
export const ETAPES = [
  "Ouverture et collecte",
  "Audit et rédaction",
  "Validation et dépôt du capital",
  "Finalisation et signatures",
  "Publicité et dépôt INPI",
  "Instruction du greffe",
  "Livraison",
] as const;

/** Ce qui vient après chaque étape, en une phrase. */
export const ENSUITE = [
  "Légalgo rédige le projet de statuts.",
  "Les statuts sont validés, puis le capital est déposé.",
  "Votre client signe les documents définitifs.",
  "L'annonce légale paraît, puis le dossier est déposé à l'INPI.",
  "Le greffe étudie le dossier et délivre le Kbis.",
  "Légalgo remet les documents au cabinet et clôt le dossier.",
  "Légalgo réunit les derniers documents, puis clôt le dossier.",
] as const;

/** Place, de 1 à 7, de l'étape nommée par le moteur. 8 : tout est fait. */
export function rangEtape(formalityType: string, label: string): number {
  if (label === "Terminé") return ETAPES.length + 1;
  return Math.max(0, formalite(formalityType)?.etapes.findIndex((etape) => etape.label === label) ?? 0) + 1;
}
