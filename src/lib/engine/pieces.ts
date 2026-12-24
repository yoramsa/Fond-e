/**
 * Catalogue des pièces que Légalgo sait reconnaître, toutes formalités confondues.
 * Ajouter une pièce = ajouter une entrée ici ; la lecture, les contrôles et
 * l'affichage en découlent.
 */
export const CHAMPS = {
  denomination: "Dénomination",
  capital: "Capital",
  siege: "Siège",
  objet: "Objet social",
  duree: "Durée",
  associe: "Associé unique",
  president: "Président",
  president_nomme: "Président nommé dans l'acte",
  montant: "Montant",
  depositaire: "Dépositaire",
  nombre_actions: "Nombre d'actions",
  nature: "Nature",
  adresse: "Adresse",
  titulaire: "Au nom de",
  nom: "Nom",
  prenoms: "Prénoms",
  date_naissance: "Date de naissance",
  lieu_naissance: "Lieu de naissance",
  nationalite: "Nationalité",
  pere: "Père",
  mere: "Mère",
  support: "Support d'annonces légales",
  mandant: "Mandant",
  mandataire: "Mandataire",
  beneficiaire: "Bénéficiaire effectif",
  activite: "Activité",
  autorite: "Autorité",
  commissaire: "Commissaire aux apports",
  siren: "SIREN",
} as const;

export type ChampCle = keyof typeof CHAMPS;
export const CHAMP_CLES = Object.keys(CHAMPS) as [ChampCle, ...ChampCle[]];

type PieceDefinition = {
  label: string;
  /** Décrit la pièce au lecteur automatique. */
  description: string;
  champs: readonly ChampCle[];
  signature?: true;
  /** Ancienneté maximale acceptée, en mois. */
  ancienneteMax?: number;
};

export const PIECES = {
  statuts: {
    label: "Statuts",
    description: "Statuts de la société, même à l'état de projet.",
    champs: ["denomination", "capital", "siege", "objet", "duree", "associe", "president", "president_nomme"],
    signature: true,
  },
  attestation_depot_fonds: {
    label: "Attestation de dépôt des fonds",
    description: "Certificat d'une banque, d'un notaire ou de la Caisse des dépôts attestant le dépôt du capital.",
    champs: ["denomination", "montant", "depositaire"],
  },
  liste_souscripteurs: {
    label: "Liste des souscripteurs",
    description: "Liste des souscripteurs d'actions avec le nombre d'actions et les sommes versées.",
    champs: ["denomination", "associe", "nombre_actions", "montant"],
    signature: true,
  },
  justificatif_siege: {
    label: "Bail ou contrat de domiciliation",
    description: "Titre d'occupation du siège : bail, contrat de domiciliation, attestation de mise à disposition.",
    champs: ["nature", "adresse", "titulaire"],
  },
  justificatif_domicile: {
    label: "Justificatif de domicile",
    description: "Facture d'énergie, d'eau ou de téléphone, quittance de loyer, avis d'imposition.",
    champs: ["nature", "adresse", "titulaire"],
    ancienneteMax: 3,
  },
  piece_identite: {
    label: "Pièce d'identité",
    description: "Carte d'identité, passeport ou titre de séjour, recto ou verso.",
    champs: ["nature", "nom", "prenoms", "date_naissance", "lieu_naissance", "nationalite"],
  },
  declaration_non_condamnation: {
    label: "Déclaration de non-condamnation et de filiation",
    description: "Déclaration sur l'honneur de non-condamnation, avec la filiation (noms des parents).",
    champs: ["nom", "prenoms", "pere", "mere"],
    signature: true,
  },
  attestation_annonce_legale: {
    label: "Attestation de parution de l'annonce légale",
    description: "Attestation de parution, ou annonce parue, d'un avis de constitution dans un support d'annonces légales.",
    champs: ["denomination", "support"],
  },
  acte_nomination: {
    label: "Acte de nomination du président",
    description: "Décision ou procès-verbal nommant le président, distinct des statuts.",
    champs: ["denomination", "president"],
    signature: true,
  },
  procuration: {
    label: "Procuration",
    description: "Pouvoir ou mandat donné à un tiers pour accomplir la formalité.",
    champs: ["mandant", "mandataire"],
    signature: true,
  },
  liste_beneficiaires_effectifs: {
    label: "Liste des bénéficiaires effectifs",
    description: "Déclaration ou liste des bénéficiaires effectifs de la société.",
    champs: ["denomination", "beneficiaire"],
    signature: true,
  },
  autorisation_activite: {
    label: "Autorisation, diplôme ou titre",
    description: "Document autorisant l'exercice d'une activité réglementée.",
    champs: ["activite", "autorite", "titulaire"],
  },
  rapport_commissaire_apports: {
    label: "Rapport du commissaire aux apports",
    description: "Rapport évaluant des apports en nature.",
    champs: ["denomination", "commissaire", "montant"],
    signature: true,
  },
  extrait_kbis: {
    label: "Extrait Kbis",
    description: "Extrait d'immatriculation d'une société déjà existante.",
    champs: ["denomination", "siren", "siege"],
    ancienneteMax: 3,
  },
} as const satisfies Record<string, PieceDefinition>;

export type PieceCode = keyof typeof PIECES;
export const PIECE_CODES = Object.keys(PIECES) as [PieceCode, ...PieceCode[]];

export function isPieceCode(value: unknown): value is PieceCode {
  return typeof value === "string" && Object.hasOwn(PIECES, value);
}

export function pieceDefinition(code: PieceCode): PieceDefinition {
  return PIECES[code];
}
