/**
 * Registre des formalités prises en charge par le moteur métier.
 *
 * Ajouter une formalité ne doit nécessiter qu'une nouvelle entrée ici (plus
 * la ligne correspondante dans `formality_types` et son propre formulaire/
 * vue) — jamais une refonte du moteur ou du schéma des dossiers.
 */
export type FormaliteCode = "creation_sasu";

export type FormaliteDefinition = {
  code: FormaliteCode;
  label: string;
};

export const FORMALITES: readonly FormaliteDefinition[] = [
  { code: "creation_sasu", label: "Création de SASU" },
];

export function formaliteLabel(code: string): string {
  return FORMALITES.find((f) => f.code === code)?.label ?? code;
}
