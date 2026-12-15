/**
 * Catalogue des clés de champ de la source de données unique
 * (dossier_facts.field_key, cahier des charges §9). Centralisé ici pour
 * éviter les fautes de frappe entre les modules qui lisent/écrivent ces
 * champs (import, règles, rédaction, UI).
 */
export const FACT_KEYS = {
  SOCIETE_NOM: "societe.nom",
  SOCIETE_ACTIVITE: "societe.activite",
  SIEGE_ADRESSE: "siege.adresse",
  SIEGE_CODE_POSTAL: "siege.code_postal",
  SIEGE_VILLE: "siege.ville",
  CAPITAL_MONTANT: "capital.montant",
  CAPITAL_LIBERE: "capital.libere",
  CAPITAL_NOMBRE_ACTIONS: "capital.nombre_actions",
  CAPITAL_VALEUR_NOMINALE: "capital.valeur_nominale",
  PRESIDENT_NOM: "president.nom",
  CLOTURE_EXERCICE: "exercice.cloture",
  BENEFICIAIRE_EFFECTIF_INFOS: "beneficiaire_effectif.infos_disponibles",
} as const;

export type FactKey = (typeof FACT_KEYS)[keyof typeof FACT_KEYS];

/** Clé d'un champ par associé (position 0-indexée). */
export function associeFactKey(position: number, field: "identite" | "apport" | "adresse"): string {
  return `associe.${position}.${field}`;
}
