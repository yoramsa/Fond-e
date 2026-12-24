import type { PieceCode } from "./pieces";

/**
 * Registre des formalités prises en charge par le moteur métier.
 *
 * Ajouter une formalité ne doit nécessiter qu'une nouvelle entrée ici (plus
 * la ligne correspondante dans `formality_types`), jamais une refonte du
 * moteur ou du schéma des dossiers.
 */
export type PieceAttendue = {
  code: string;
  label: string;
  /** N'importe laquelle de ces pièces satisfait l'attente. */
  accepte: readonly PieceCode[];
  /** Absent : toujours attendue. Présent : seulement dans ce cas. */
  cas?: string;
  /** Information lue dans une pièce qui rend l'attente ferme. */
  exigeeSi?: { piece: PieceCode; champ: string; valeur: string };
};

export type FormaliteDefinition = {
  code: string;
  label: string;
  pieces: readonly PieceAttendue[];
};

/*
 * Pièces SASU d'après l'INPI (« Créer une SAS ») et le guide des formalités
 * d'Infogreffe, pour un président personne physique et un apport en numéraire.
 */
const CREATION_SASU: FormaliteDefinition = {
  code: "creation_sasu",
  label: "Création de SASU",
  pieces: [
    { code: "statuts", label: "Statuts signés", accepte: ["statuts"] },
    {
      code: "depot_fonds",
      label: "Attestation de dépôt des fonds",
      accepte: ["attestation_depot_fonds"],
    },
    { code: "souscripteurs", label: "Liste des souscripteurs", accepte: ["liste_souscripteurs"] },
    {
      code: "siege",
      label: "Justificatif du siège",
      accepte: ["justificatif_siege", "justificatif_domicile"],
    },
    { code: "identite", label: "Pièce d'identité du président", accepte: ["piece_identite"] },
    {
      code: "non_condamnation",
      label: "Déclaration de non-condamnation et de filiation",
      accepte: ["declaration_non_condamnation"],
    },
    {
      code: "annonce_legale",
      label: "Attestation de parution de l'annonce légale",
      accepte: ["attestation_annonce_legale"],
    },
    {
      code: "nomination",
      label: "Acte de nomination du président",
      accepte: ["acte_nomination"],
      cas: "si les statuts ne le nomment pas",
      exigeeSi: { piece: "statuts", champ: "president_nomme", valeur: "non" },
    },
    {
      code: "procuration",
      label: "Procuration",
      accepte: ["procuration"],
      cas: "si le cabinet signe la formalité pour son client",
    },
    {
      code: "beneficiaires",
      label: "Liste des bénéficiaires effectifs",
      accepte: ["liste_beneficiaires_effectifs"],
      cas: "si elle n'est pas saisie directement au guichet",
    },
    {
      code: "activite",
      label: "Autorisation, diplôme ou titre",
      accepte: ["autorisation_activite"],
      cas: "si l'activité est réglementée",
    },
    {
      code: "apports",
      label: "Rapport du commissaire aux apports",
      accepte: ["rapport_commissaire_apports"],
      cas: "en cas d'apport en nature, sauf dispense",
    },
    {
      code: "kbis_president",
      label: "Extrait Kbis du président",
      accepte: ["extrait_kbis"],
      cas: "si le président est une société",
    },
  ],
};

export const FORMALITES: readonly FormaliteDefinition[] = [CREATION_SASU];

export function formalite(code: string): FormaliteDefinition | undefined {
  return FORMALITES.find((f) => f.code === code);
}

export function formaliteLabel(code: string): string {
  return formalite(code)?.label ?? code;
}
