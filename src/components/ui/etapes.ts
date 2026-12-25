import { formalite } from "@/lib/engine/formalites";

/** Les sept étapes de l'organigramme. Le moteur suit les six premières ; la septième reste à venir. */
export const ETAPES = [
  "Ouverture et collecte",
  "Audit et rédaction",
  "Validation et dépôt du capital",
  "Finalisation et signatures",
  "Publicité et dépôt INPI",
  "Instruction du greffe",
  "Livraison et facturation",
] as const;

/** Place, de 1 à 7, de l'étape nommée par le moteur. */
export function rangEtape(formalityType: string, label: string): number {
  if (label === "Terminé") return 7;
  return Math.max(0, formalite(formalityType)?.etapes.findIndex((etape) => etape.label === label) ?? 0) + 1;
}
