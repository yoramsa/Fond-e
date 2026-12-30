import type { TypeValeur } from "./valeurs";

/**
 * Catalogue des pièces que Légalgo connaît, toutes formalités confondues.
 * La reconnaissance, l'extraction et les contrôles sont dans `regles/`.
 */
type ChampDefinition = { label: string; type: TypeValeur };

export const CHAMPS = {
  denomination: { label: "Dénomination", type: "texte" },
  capital: { label: "Capital", type: "montant" },
  nombre_actions: { label: "Nombre d'actions", type: "entier" },
  valeur_nominale: { label: "Valeur d'une action", type: "montant" },
  siege: { label: "Siège", type: "adresse" },
  objet: { label: "Objet social", type: "texte" },
  duree: { label: "Durée (années)", type: "entier" },
  associe: { label: "Associé unique", type: "nom" },
  president: { label: "Président", type: "nom" },
  president_nomme: { label: "Président nommé dans l'acte", type: "oui_non" },
  president_societe: { label: "Le président est une société", type: "oui_non" },
  apport_nature: { label: "Apport en nature", type: "oui_non" },
  projet: { label: "Document à l'état de projet", type: "oui_non" },
  montant: { label: "Montant", type: "montant" },
  depositaire: { label: "Dépositaire", type: "texte" },
  nature: { label: "Nature", type: "texte" },
  adresse: { label: "Adresse", type: "adresse" },
  titulaire: { label: "Au nom de", type: "nom" },
  nom: { label: "Nom", type: "nom" },
  prenoms: { label: "Prénoms", type: "nom" },
  date_naissance: { label: "Date de naissance", type: "date" },
  lieu_naissance: { label: "Lieu de naissance", type: "texte" },
  nationalite: { label: "Nationalité", type: "texte" },
  mrz: { label: "Bande de lecture optique", type: "texte" },
  pere: { label: "Père", type: "nom" },
  mere: { label: "Mère", type: "nom" },
  support: { label: "Support d'annonces légales", type: "texte" },
  mandant: { label: "Mandant", type: "nom" },
  mandataire: { label: "Mandataire", type: "texte" },
  beneficiaire: { label: "Bénéficiaire effectif", type: "nom" },
  activite: { label: "Activité", type: "texte" },
  autorite: { label: "Autorité", type: "texte" },
  commissaire: { label: "Commissaire aux apports", type: "nom" },
  siren: { label: "SIREN", type: "siren" },
  date_document: { label: "Date du document", type: "date" },
  date_expiration: { label: "Valable jusqu'au", type: "date" },
} as const satisfies Record<string, ChampDefinition>;

export type ChampCle = keyof typeof CHAMPS;
export const CHAMP_CLES = Object.keys(CHAMPS) as [ChampCle, ...ChampCle[]];

export function champDefinition(cle: ChampCle): ChampDefinition {
  return CHAMPS[cle];
}

type PieceDefinition = {
  label: string;
  description: string;
  /** Informations recherchées, dans l'ordre d'affichage. */
  champs: readonly ChampCle[];
  /** Sans elles, la pièce est à compléter par une personne. */
  indispensables: readonly ChampCle[];
  signature?: true;
};

export const PIECES = {
  statuts: {
    label: "Statuts",
    description: "Statuts de la société, signés ou à l'état de projet.",
    champs: [
      "denomination", "capital", "nombre_actions", "valeur_nominale", "siege", "objet", "duree",
      "associe", "date_naissance", "president", "president_nomme", "president_societe",
      "apport_nature", "projet", "date_document",
    ],
    indispensables: ["denomination", "capital", "siege"],
    signature: true,
  },
  attestation_depot_fonds: {
    label: "Attestation de dépôt des fonds",
    description: "Certificat d'une banque ou d'un notaire attestant le dépôt du capital.",
    champs: ["denomination", "montant", "depositaire", "date_document"],
    indispensables: ["montant"],
  },
  liste_souscripteurs: {
    label: "Liste des souscripteurs",
    description: "Souscripteurs d'actions, nombre d'actions et sommes versées.",
    champs: ["denomination", "associe", "nombre_actions", "montant", "date_document"],
    indispensables: ["associe", "montant"],
    signature: true,
  },
  justificatif_siege: {
    label: "Bail ou contrat de domiciliation",
    description: "Titre d'occupation du siège : bail, domiciliation, mise à disposition.",
    champs: ["nature", "adresse", "titulaire", "denomination", "date_document"],
    indispensables: ["adresse"],
  },
  justificatif_domicile: {
    label: "Justificatif de domicile",
    description: "Facture d'énergie, d'eau ou d'internet, quittance de loyer, avis d'imposition.",
    champs: ["nature", "adresse", "titulaire", "date_document"],
    indispensables: ["adresse", "titulaire", "date_document"],
  },
  piece_identite: {
    label: "Pièce d'identité",
    description: "Carte d'identité, passeport ou titre de séjour, recto ou verso.",
    champs: [
      "nature", "nom", "prenoms", "date_naissance", "lieu_naissance", "nationalite",
      "date_expiration", "mrz",
    ],
    indispensables: ["nom", "prenoms", "date_naissance", "date_expiration"],
  },
  declaration_non_condamnation: {
    label: "Déclaration de non-condamnation et de filiation",
    description: "Déclaration sur l'honneur de non-condamnation, avec les noms des parents.",
    champs: ["nom", "date_naissance", "pere", "mere", "date_document"],
    indispensables: ["nom", "pere", "mere"],
    signature: true,
  },
  attestation_annonce_legale: {
    label: "Attestation de parution de l'annonce légale",
    description: "Attestation de parution, ou annonce parue, d'un avis de constitution.",
    champs: ["denomination", "capital", "siege", "president", "support", "date_document"],
    indispensables: ["denomination"],
  },
  texte_annonce_legale: {
    label: "Texte de l'annonce légale",
    description: "Avis de constitution à envoyer au journal. Il ne prouve pas que l'annonce est parue.",
    champs: [],
    indispensables: [],
  },
  acte_nomination: {
    label: "Acte de nomination du président",
    description: "Décision nommant le président, distincte des statuts.",
    champs: ["denomination", "president", "date_document"],
    indispensables: ["president"],
    signature: true,
  },
  procuration: {
    label: "Procuration",
    description: "Pouvoir donné à un tiers pour accomplir la formalité.",
    champs: ["mandant", "mandataire", "denomination", "date_document"],
    indispensables: ["mandant", "mandataire"],
    signature: true,
  },
  liste_beneficiaires_effectifs: {
    label: "Liste des bénéficiaires effectifs",
    description: "Déclaration des bénéficiaires effectifs de la société.",
    champs: ["denomination", "beneficiaire", "date_document"],
    indispensables: ["beneficiaire"],
    signature: true,
  },
  autorisation_activite: {
    label: "Autorisation, diplôme ou titre",
    description: "Document autorisant l'exercice d'une activité réglementée.",
    champs: ["activite", "autorite", "titulaire", "date_document"],
    indispensables: [],
  },
  rapport_commissaire_apports: {
    label: "Rapport du commissaire aux apports",
    description: "Rapport évaluant des apports en nature.",
    champs: ["denomination", "commissaire", "montant", "date_document"],
    indispensables: ["montant"],
    signature: true,
  },
  extrait_kbis: {
    label: "Extrait Kbis",
    description: "Extrait d'immatriculation d'une société.",
    champs: ["denomination", "siren", "capital", "siege", "president", "date_document"],
    indispensables: ["denomination", "siren"],
  },
  // Les suivantes n'ont pas de règle de reconnaissance : leur type est posé au dépôt, ou choisi par l'équipe.
  lettre_mission: {
    label: "Lettre de mission",
    description: "Lettre de mission signée entre le cabinet et son client.",
    champs: [],
    indispensables: [],
    signature: true,
  },
  preuve_depot: {
    label: "Preuve de dépôt à l'INPI",
    description: "Récépissé remis par le Guichet unique au dépôt de la formalité.",
    champs: [],
    indispensables: [],
  },
  statuts_enregistres: {
    label: "Statuts enregistrés",
    description: "Statuts enregistrés par le greffe, remis avec le Kbis.",
    champs: [],
    indispensables: [],
  },
  justificatif_beneficiaires: {
    label: "Justificatif des bénéficiaires effectifs",
    description: "Document du greffe sur les bénéficiaires effectifs de la société créée.",
    champs: [],
    indispensables: [],
  },
  piece_complementaire: {
    label: "Pièce complémentaire",
    description: "Tout autre document utile, par exemple demandé par le greffe.",
    champs: [],
    indispensables: [],
  },
} as const satisfies Record<string, PieceDefinition>;

export type PieceCode = keyof typeof PIECES;
export const PIECE_CODES = Object.keys(PIECES) as [PieceCode, ...PieceCode[]];

export function isPieceCode(value: unknown): value is PieceCode {
  return typeof value === "string" && Object.hasOwn(PIECES, value);
}

export function isChampCle(value: unknown): value is ChampCle {
  return typeof value === "string" && Object.hasOwn(CHAMPS, value);
}

export function pieceDefinition(code: PieceCode): PieceDefinition {
  return PIECES[code];
}

/** Ces pièces n'ont pas de règle de lecture : une personne dit que c'est bien elles, et cette réponse suffit. */
export const RECONNUES_A_LA_MAIN: ReadonlySet<PieceCode> = new Set(["lettre_mission", "preuve_depot", "statuts_enregistres", "justificatif_beneficiaires", "piece_complementaire"]);
