import { LIEUX_DE_SIGNATURE } from "./statuts/signature";
import type { InformationDefinition } from "./informations";
import type { ChampCle, PieceCode } from "./pieces";
import { SOURCES, type RegleMeta } from "./regles/types";

/**
 * Registre des formalités. Ajouter une formalité = ajouter une entrée ici (et la
 * ligne correspondante dans `formality_types`), sans toucher au moteur.
 */
export const CATEGORIES = {
  initial: {
    label: "À fournir pour démarrer",
    description: "Documents demandés dès l'ouverture, au client ou au cabinet.",
  },
  conditionnel: {
    label: "Selon la situation",
    description: "Nécessaires seulement si le cas se présente.",
  },
  produit: {
    label: "Préparés par Légalgo",
    description: "Rien à demander au client. Légalgo prépare ces documents avec le dossier, l'équipe les relit.",
  },
  ulterieur: {
    label: "Plus tard",
    description: "Attendus à une étape future. Rien à demander maintenant.",
  },
  organisme: {
    label: "Délivrés par un organisme",
    description: "Remis par une banque, un journal ou le greffe, le moment venu.",
  },
} as const;
export type Categorie = keyof typeof CATEGORIES;

/** Faits établis par les pièces du dossier, pour décider d'une condition. */
export type Faits = {
  valeur: (piece: PieceCode, champ: ChampCle) => string | null;
  denomination: string | null;
  /** Réponse déclarée à une information demandée ; null si elle manque ou reste incertaine. */
  reponse: (code: string) => string | null;
};

export type AttenteDefinition = RegleMeta & {
  code: string;
  label: string;
  categorie: Categorie;
  /** N'importe laquelle de ces pièces satisfait l'attente. */
  accepte: readonly PieceCode[];
  /** Satisfaite seulement par une pièce signée. */
  signee?: true;
  /** Attentes à satisfaire avant : tant qu'elles ne le sont pas, celle-ci est « à venir ». */
  apres?: readonly string[];
  /** Quand le document arrive, en clair. */
  quand: string;
  qui: string;
  condition?: {
    question: string;
    /** Réponse déduite des pièces ; null si elles ne permettent pas de conclure. */
    deduire?: (faits: Faits) => "oui" | "non" | null;
  };
  /** À qui le demander, quand ce n'est pas au client. */
  destinataire?: "cabinet";
  /** Légalgo l'obtient lui-même : jamais proposé dans une demande. */
  interne?: true;
  /** L'information où l'équipe confirme avoir comparé ce document au texte validé. Sans elle, il ne compte pas. */
  confirmation?: string;
  /** Société concernée par un extrait Kbis : celle qu'on crée, ou une autre. */
  societe?: "creee" | "autre";
};

/** Ce qui ne se lit dans aucun document : un accord, un dépôt, une décision du greffe, la remise au cabinet. */
export type FaitEtape = "accord_statuts" | "depot" | "acceptation" | "cloture";

/** Étape de l'organigramme. Terminée quand ses documents sont acceptés et ses faits établis. */
type EtapeDefinition = { label: string; attentes: readonly string[]; faits?: readonly FaitEtape[] };

export type FormaliteDefinition = {
  /** Forme de la société que cette formalité crée. */
  forme?: string;
  code: string;
  label: string;
  etapes: readonly EtapeDefinition[];
  attentes: readonly AttenteDefinition[];
  informations: readonly InformationDefinition[];
  /** Les informations servent à préparer ce document : une fois là, il n'y a plus rien à demander. */
  informationsPour: string;
};

type Saisie = Omit<AttenteDefinition, keyof RegleMeta> & {
  description: string;
  source: RegleMeta["source"];
  version?: number;
};

function attente(saisie: Saisie): AttenteDefinition {
  return {
    version: 1,
    validation: "a_valider",
    id: `ATT-SASU-${saisie.code.toUpperCase().replaceAll("_", "-")}`,
    titre: saisie.label,
    ...saisie,
  };
}

function information(
  saisie: Omit<InformationDefinition, keyof RegleMeta> & { titre: string; version?: number } & Partial<Pick<RegleMeta, "description" | "source">>
): InformationDefinition {
  return {
    version: 1,
    validation: "a_valider",
    id: `DEM-SASU-${saisie.code.toUpperCase().replaceAll("_", "-")}`,
    description: "Information nécessaire à la rédaction des actes, demandée seulement si aucune pièce ne la donne.",
    source: SOURCES.parcours,
    ...saisie,
  };
}

/** L'information où l'équipe confirme que les statuts signés sont bien le texte validé : l'identifiant du fichier. */
export const CONFORMITE_STATUTS = "statuts_conformes";
/** Ce qui doit être réuni avant de déposer sur le Guichet unique. Un document sans objet ne bloque pas. */
export const PIECES_DU_DEPOT = [
  "identite", "siege", "president_societe", "depot_fonds", "souscripteurs", "apports", "statuts_signes", "nomination",
  "non_condamnation", "procuration", "activite", "beneficiaires", "annonce_legale",
] as const;

/** L'information où l'équipe note qu'un acte est parti à la signature, ou au journal : l'empreinte du texte. */
export const codeEnvoi = (acte: string) => (acte === "statuts_signes" ? "signature_envoi" : `envoi_${acte}`);
export const estEnvoi = (code: string) => code === "signature_envoi" || code.startsWith("envoi_");
export const codeLieu = (acte: string) => (acte === "statuts_signes" ? "signature_lieu" : `lieu_${acte}`);
/** L'information où l'équipe note qu'un acte est validé. */
export const codeValidation = (acte: string) => `valide_${acte}`;

const oui = (valeur: string | null) => (valeur?.toLowerCase() === "oui" ? "oui" : null);

export const PRESIDENT = {
  moi: "L'associé unique lui-même",
  autre: "Une autre personne",
  societe: "Une société",
} as const;
export const APPORTS = { argent: "De l'argent seulement", biens: "Des biens, avec ou sans argent" } as const;

export const REMUNERATION = { oui: "Oui", non: "Non", plus_tard: "À décider plus tard" } as const;
export const CIVILITES = { madame: "Madame", monsieur: "Monsieur" } as const;

/** Renseignée par l'équipe quand elle prépare les statuts. Rien n'est demandé au client ni au cabinet. */
const pourStatuts = (
  code: string,
  titre: string,
  question: string,
  type: InformationDefinition["type"],
  plus: Pick<Partial<InformationDefinition>, "aide" | "choix"> = {}
): InformationDefinition =>
  information({
    code, titre: `Statuts : ${titre}`, question, type, qui: "equipe", ...plus,
    description: "Case du modèle de statuts qu'aucune question au client ne remplit. L'équipe la renseigne en préparant le projet.",
    source: SOURCES.modele_statuts,
  });

/** Renseignée par l'équipe quand elle prépare un autre acte : procuration, déclaration, liste, avis. */
const pourActe = (...[code, titre, question, type, plus]: Parameters<typeof pourStatuts>): InformationDefinition =>
  information({
    code, titre: `Actes : ${titre}`, question, type, qui: "equipe", ...plus,
    description: "Case d'un modèle d'acte qu'aucune question au client ne remplit. L'équipe la renseigne en préparant l'acte.",
    source: SOURCES.modele_actes,
  });

const personne = (code: string, qui: string): InformationDefinition[] => [
  pourStatuts(`${code}_civilite`, `civilité ${qui}`, `Civilité ${qui}`, "choix", { choix: Object.values(CIVILITES) }),
  pourStatuts(`${code}_nom`, `nom ${qui}`, `Prénoms et nom ${qui}`, "nom"),
  pourStatuts(`${code}_naissance`, `date de naissance ${qui}`, `Date de naissance ${qui}`, "date"),
  pourStatuts(`${code}_lieu`, `lieu de naissance ${qui}`, `Ville de naissance ${qui}`, "texte", { aide: "Ajoutez le pays si ce n'est pas la France." }),
  pourStatuts(`${code}_nationalite`, `nationalité ${qui}`, `Nationalité ${qui}`, "texte", { aide: "Au féminin, par exemple « française »." }),
  pourStatuts(`${code}_adresse`, `adresse personnelle ${qui}`, `Adresse personnelle ${qui}`, "adresse"),
];

const ETAPES_SASU: readonly EtapeDefinition[] = [
  { label: "Ouverture et collecte", attentes: ["identite", "siege", "president_societe"] },
  { label: "Audit et rédaction", attentes: ["projet_statuts"] },
  { label: "Dépôt du capital", attentes: ["souscripteurs", "apports", "depot_fonds"], faits: ["accord_statuts"] },
  { label: "Signatures", attentes: ["statuts_signes", "nomination", "non_condamnation", "procuration"] },
  { label: "Publicité et dépôt", attentes: ["annonce_legale", "activite", "beneficiaires", "preuve_depot"], faits: ["depot"] },
  { label: "Instruction du greffe", attentes: ["kbis"], faits: ["acceptation"] },
  { label: "Livraison", attentes: ["statuts_enregistres", "justificatif_beneficiaires"], faits: ["cloture"] },
];

/**
 * RÈGLE PROVISOIRE, à confirmer par l'associé. L'étape qui ne se termine pas sans la lettre de mission signée.
 * Pour la changer, écrire ici le nom d'une autre étape : rien d'autre n'est à modifier.
 */
const LETTRE_DE_MISSION_OBLIGATOIRE = "Ouverture et collecte";

const CREATION_SASU: FormaliteDefinition = {
  code: "creation_sasu",
  label: "Création de SASU",
  forme: "SASU",
  etapes: ETAPES_SASU.map((etape) => (etape.label === LETTRE_DE_MISSION_OBLIGATOIRE ? { ...etape, attentes: ["lettre_mission", ...etape.attentes] } : etape)),
  informationsPour: "projet_statuts",
  attentes: [
    attente({
      code: "lettre_mission",
      label: "Lettre de mission signée",
      categorie: "initial",
      accepte: ["lettre_mission"],
      signee: true,
      destinataire: "cabinet",
      quand: "Dès l'ouverture du dossier",
      qui: "Cabinet",
      description: "La lettre de mission signée entre le cabinet et son client. Légalgo la vérifie et la conserve, mais ne la rédige pas.",
      source: SOURCES.organigramme,
    }),
    attente({
      code: "identite",
      label: "Pièce d'identité du président",
      categorie: "initial",
      accepte: ["piece_identite"],
      quand: "Dès l'ouverture du dossier",
      qui: "Client",
      description: "Copie de la carte d'identité ou du passeport en cours de validité du président.",
      source: SOURCES.annexe,
    }),
    attente({
      code: "siege",
      label: "Justificatif du siège",
      categorie: "initial",
      accepte: ["justificatif_siege", "justificatif_domicile"],
      quand: "Dès l'ouverture du dossier",
      qui: "Client",
      description: "Bail, contrat de domiciliation ou, si le siège est au domicile du président, justificatif de domicile de moins de trois mois.",
      source: SOURCES.annexe,
    }),

    attente({
      code: "nomination",
      version: 2,
      label: "Acte de nomination du président",
      categorie: "conditionnel",
      accepte: ["acte_nomination"],
      signee: true,
      apres: ["statuts_signes"],
      quand: "Avec la signature des statuts",
      qui: "Légalgo, puis signature du client",
      condition: {
        question: "Le président est-il nommé par un acte séparé des statuts ?",
        deduire: ({ valeur }) => {
          const nomme = valeur("statuts", "president_nomme");
          return nomme === "non" ? "oui" : nomme === "oui" ? "non" : null;
        },
      },
      description: "Nécessaire seulement si les statuts ne désignent pas le premier président.",
      source: SOURCES.infogreffe,
    }),
    attente({
      code: "president_societe",
      version: 2,
      label: "Extrait Kbis de la société présidente",
      categorie: "conditionnel",
      accepte: ["extrait_kbis"],
      societe: "autre",
      quand: "Dès que ce cas est connu",
      qui: "Client",
      condition: {
        question: "Le président est-il une société ?",
        deduire: ({ valeur, reponse }) =>
          oui(valeur("statuts", "president_societe")) ??
          (valeur("statuts", "president") ? "non" : null) ??
          { [PRESIDENT.societe]: "oui" as const, [PRESIDENT.moi]: "non" as const, [PRESIDENT.autre]: "non" as const }[
            reponse("president") ?? ""
          ] ??
          null,
      },
      description: "Le président d'une SASU peut être une personne morale déjà immatriculée.",
      source: SOURCES.infogreffe,
    }),
    attente({
      code: "activite",
      version: 2,
      label: "Autorisation, diplôme ou titre",
      categorie: "conditionnel",
      accepte: ["autorisation_activite"],
      quand: "Avant le dépôt de la formalité",
      qui: "Client",
      condition: { question: "L'activité est-elle réglementée ?" },
      description: "Selon l'activité exercée. Le moteur ne décide jamais seul qu'une activité est réglementée.",
      source: SOURCES.infogreffe,
    }),
    attente({
      code: "apports",
      version: 2,
      label: "Rapport du commissaire aux apports",
      categorie: "conditionnel",
      accepte: ["rapport_commissaire_apports"],
      quand: "Avant la signature des statuts",
      qui: "Commissaire aux apports",
      condition: {
        question: "Y a-t-il un apport en nature qui exige un commissaire aux apports ?",
        // Un apport en biens se discute au cas par cas : seule son absence est tranchée ici.
        deduire: ({ reponse }) => (reponse("apports") === APPORTS.argent ? "non" : null),
      },
      description: "Dispense possible si aucun apport en nature ne dépasse 30 000 € et si leur total n'excède pas la moitié du capital.",
      source: SOURCES.apports,
    }),
    attente({
      code: "procuration",
      version: 3,
      label: "Procuration",
      categorie: "produit",
      accepte: ["procuration"],
      signee: true,
      apres: ["statuts_signes"],
      quand: "Avec la signature des statuts",
      qui: "Légalgo, puis signature du client",
      description: "Pouvoir donné pour accomplir la formalité au nom du client.",
      source: SOURCES.organigramme,
    }),
    attente({
      code: "beneficiaires",
      version: 2,
      label: "Liste des bénéficiaires effectifs",
      categorie: "conditionnel",
      accepte: ["liste_beneficiaires_effectifs"],
      apres: ["statuts_signes"],
      quand: "Au dépôt de la formalité",
      qui: "Cabinet",
      condition: { question: "Faut-il un document séparé pour les bénéficiaires effectifs ?" },
      description: "La déclaration se saisit en principe directement au guichet unique : un document séparé est rarement nécessaire.",
      source: SOURCES.domicile,
    }),

    attente({
      code: "projet_statuts",
      label: "Projet de statuts",
      categorie: "produit",
      accepte: ["statuts"],
      quand: "Une fois les informations du client réunies",
      qui: "Légalgo",
      description: "Rédigé à partir des informations du dossier, puis validé par le cabinet.",
      source: SOURCES.bpifrance,
    }),
    attente({
      code: "non_condamnation",
      label: "Déclaration de non-condamnation et de filiation",
      categorie: "produit",
      accepte: ["declaration_non_condamnation"],
      version: 2,
      signee: true,
      quand: "Avec la signature des statuts",
      qui: "Légalgo, puis signature du président",
      description: "Attestation sur l'honneur du président, avec sa filiation. Si le président est une société, son représentant la signe.",
      source: SOURCES.annexe,
    }),
    attente({
      code: "souscripteurs",
      label: "Liste des souscripteurs",
      categorie: "produit",
      accepte: ["liste_souscripteurs"],
      version: 2,
      quand: "Avant le dépôt du capital",
      qui: "Légalgo",
      description: "Nombre d'actions souscrites et sommes versées. Remise à la banque avec le projet de statuts, puis jointe au certificat de dépôt.",
      source: SOURCES.bpifrance,
    }),

    attente({
      code: "statuts_signes",
      version: 2,
      label: "Statuts datés et signés",
      categorie: "ulterieur",
      accepte: ["statuts"],
      signee: true,
      confirmation: CONFORMITE_STATUTS,
      apres: ["projet_statuts", "depot_fonds"],
      quand: "Après validation du projet et dépôt du capital",
      qui: "Client",
      description: "Version définitive, datée et signée par l'associé unique. L'équipe confirme que c'est bien le texte validé.",
      source: SOURCES.bpifrance,
    }),

    attente({
      code: "depot_fonds",
      label: "Attestation de dépôt des fonds",
      categorie: "organisme",
      accepte: ["attestation_depot_fonds"],
      apres: ["projet_statuts"],
      quand: "Après le dépôt du capital, sur la base du projet de statuts",
      qui: "Banque ou notaire",
      description: "Certificat du dépositaire, obtenu avant la signature des statuts.",
      source: SOURCES.bpifrance,
    }),
    attente({
      code: "annonce_legale",
      label: "Attestation de parution de l'annonce légale",
      categorie: "organisme",
      accepte: ["attestation_annonce_legale"],
      apres: ["statuts_signes"],
      quand: "Après la signature des statuts",
      qui: "Support d'annonces légales",
      description: "Attestation de parution de l'avis de constitution.",
      source: SOURCES.bpifrance,
    }),
    attente({
      code: "preuve_depot",
      label: "Preuve de dépôt à l'INPI",
      categorie: "organisme",
      accepte: ["preuve_depot"],
      interne: true,
      // Tout ce que l'équipe joint au dépôt.
      apres: PIECES_DU_DEPOT,
      quand: "Le jour du dépôt sur le Guichet unique",
      qui: "INPI",
      description: "Récépissé ou accusé remis par le Guichet unique quand la formalité est déposée.",
      source: SOURCES.organigramme,
    }),
    attente({
      code: "kbis",
      version: 2,
      label: "Extrait Kbis de la société créée",
      categorie: "organisme",
      accepte: ["extrait_kbis"],
      societe: "creee",
      apres: ["statuts_signes", "annonce_legale", "preuve_depot"],
      quand: "Après l'immatriculation",
      qui: "Greffe",
      description: "Délivré une fois le dossier accepté. Il permet de débloquer le capital.",
      source: SOURCES.bpifrance,
    }),
    attente({
      code: "statuts_enregistres",
      label: "Statuts enregistrés",
      categorie: "organisme",
      accepte: ["statuts_enregistres"],
      interne: true,
      apres: ["kbis"],
      quand: "Après l'immatriculation",
      qui: "Greffe",
      description: "Les statuts tels que le greffe les a enregistrés, remis au cabinet avec le Kbis.",
      source: SOURCES.organigramme,
    }),
    attente({
      code: "justificatif_beneficiaires",
      label: "Justificatif des bénéficiaires effectifs",
      categorie: "conditionnel",
      accepte: ["justificatif_beneficiaires"],
      interne: true,
      apres: ["kbis"],
      quand: "Après l'immatriculation",
      qui: "Greffe",
      condition: { question: "Faut-il remettre au cabinet un justificatif des bénéficiaires effectifs ?" },
      description: "Remis au cabinet avec le Kbis quand il est nécessaire.",
      source: SOURCES.organigramme,
    }),
  ],
  informations: [
    information({
      code: "denomination",
      titre: "Demander : nom de la société",
      question: "Quel sera le nom de la société ?",
      type: "texte",
      qui: "client",
      connue: [{ piece: "statuts", champ: "denomination" }, "nom_du_dossier"],
    }),
    information({
      code: "sigle",
      titre: "Demander : sigle",
      question: "La société aura-t-elle un sigle ?",
      aide: "Une abréviation du nom. Laissez vide s'il n'y en a pas.",
      type: "texte",
      qui: "client",
      facultative: true,
    }),
    information({
      code: "activite",
      titre: "Demander : activité",
      question: "Quelle sera l'activité de la société ?",
      aide: "Décrivez en quelques phrases ce que vous allez vendre ou proposer, et à qui.",
      type: "texte_long",
      qui: "client",
      connue: [{ piece: "statuts", champ: "objet" }],
    }),
    information({
      code: "siege_occupation",
      titre: "Demander : occupation du siège",
      question: "Où sera installée la société ?",
      type: "choix",
      choix: ["Au domicile du président", "Dans un local loué", "Dans une société de domiciliation", "Chez un tiers"],
      qui: "client",
    }),
    information({
      code: "siege_adresse",
      titre: "Demander : adresse du siège",
      question: "À quelle adresse ?",
      type: "adresse",
      qui: "client",
      connue: [
        { piece: "statuts", champ: "siege" },
        { piece: "justificatif_siege", champ: "adresse" },
        { piece: "justificatif_domicile", champ: "adresse" },
      ],
    }),
    information({
      code: "capital",
      titre: "Demander : montant du capital",
      question: "Quel montant souhaitez-vous mettre au capital ?",
      type: "montant",
      qui: "client",
      connue: [{ piece: "statuts", champ: "capital" }],
    }),
    information({
      code: "capital_verse",
      titre: "Demander : somme versée",
      question: "Quelle somme verserez-vous dès la création ?",
      aide: "Au moins la moitié des apports en argent ; le reste peut être versé plus tard.",
      type: "montant",
      qui: "client",
    }),
    information({
      code: "nombre_actions",
      titre: "Demander : nombre d'actions",
      question: "En combien d'actions le capital sera-t-il divisé ?",
      aide: "Laissez vide si vous n'avez pas de préférence.",
      type: "entier",
      qui: "client",
      facultative: true,
      connue: [{ piece: "statuts", champ: "nombre_actions" }],
    }),
    information({
      code: "apports",
      titre: "Demander : nature des apports",
      question: "Qu'apportez-vous à la société ?",
      type: "choix",
      choix: Object.values(APPORTS),
      qui: "client",
    }),
    information({
      code: "president",
      titre: "Demander : président",
      question: "Qui sera président de la société ?",
      type: "choix",
      choix: Object.values(PRESIDENT),
      qui: "client",
    }),
    information({
      code: "pere",
      titre: "Demander : père du président",
      question: "Nom et prénoms du père du président",
      aide: "Demandés par le greffe pour la déclaration de filiation.",
      type: "nom",
      qui: "client",
      connue: [{ piece: "declaration_non_condamnation", champ: "pere" }],
    }),
    information({
      code: "mere",
      titre: "Demander : mère du président",
      question: "Nom de naissance et prénoms de la mère du président",
      type: "nom",
      qui: "client",
      connue: [{ piece: "declaration_non_condamnation", champ: "mere" }],
    }),
    information({
      code: "situation_matrimoniale",
      titre: "Demander : situation matrimoniale",
      question: "Quelle est la situation matrimoniale de l'associé unique ?",
      type: "choix",
      choix: ["Célibataire", "En couple marié", "En couple pacsé", "Divorce prononcé", "Veuvage"],
      qui: "client",
    }),
    information({
      code: "cloture",
      titre: "Demander : premier exercice",
      question: "À quelle date se terminera le premier exercice ?",
      aide: "Souvent le 31 décembre.",
      type: "date",
      qui: "cabinet",
    }),
    information({
      code: "regime_fiscal",
      titre: "Demander : régime fiscal",
      question: "Quel régime fiscal retenir pour les bénéfices ?",
      type: "choix",
      choix: ["Impôt sur les sociétés", "Impôt sur le revenu (option temporaire)"],
      qui: "cabinet",
    }),
    information({
      code: "tva",
      titre: "Demander : régime de TVA",
      question: "Quel régime de TVA retenir ?",
      type: "choix",
      choix: ["Franchise en base", "Réel simplifié", "Réel normal"],
      qui: "cabinet",
    }),
    information({
      code: "remuneration",
      titre: "Demander : rémunération du président",
      question: "Le président sera-t-il rémunéré ?",
      type: "choix",
      choix: Object.values(REMUNERATION),
      qui: "cabinet",
    }),

    pourStatuts("objet_social", "objet social", "Objet social, tel qu'il sera écrit dans les statuts", "texte_long", {
      aide: "Partez des mots du client et reformulez-les si besoin.",
    }),
    pourStatuts("tribunal_ville", "tribunal du siège", "Ville du tribunal de commerce dont dépend le siège", "texte"),
    ...personne("associe", "de l'associé unique"),
    ...personne("president", "du président"),
    pourStatuts("presidente_nom", "nom de la société présidente", "Nom de la société présidente", "texte"),
    pourStatuts("presidente_forme", "forme de la société présidente", "Forme de la société présidente", "texte", {
      aide: "En toutes lettres, par exemple « société à responsabilité limitée ».",
    }),
    pourStatuts("presidente_capital", "capital de la société présidente", "Capital de la société présidente", "montant"),
    pourStatuts("presidente_siege", "siège de la société présidente", "Adresse du siège de la société présidente", "adresse"),
    pourStatuts("presidente_rcs", "RCS de la société présidente", "Ville du registre (RCS) de la société présidente", "texte"),
    pourStatuts("presidente_siren", "SIREN de la société présidente", "Numéro SIREN de la société présidente", "siren"),
    pourStatuts("presidente_representant", "représentant de la société présidente", "Prénoms et nom de son représentant", "nom"),
    pourStatuts("presidente_qualite", "qualité du représentant", "En quelle qualité la représente-t-il ?", "texte", { aide: "Par exemple « gérant » ou « président »." }),
    pourStatuts("mandat_president", "durée du mandat", "Durée du mandat du président, en années", "entier", { aide: "Le modèle ne prévoit pas de mandat sans limite de durée." }),
    pourStatuts("mandataire", "mandataire avant l'immatriculation", "Qui pourra agir pour la société avant l'immatriculation ?", "nom", {
      aide: "Prénoms et nom. Le modèle lui donne pouvoir pour tous les actes.",
    }),
    pourStatuts("actes_accomplis", "actes déjà accomplis", "Actes déjà accomplis pour la société en formation", "texte_long", {
      aide: "Date, acte et montant, un par ligne. S'il n'y en a aucun, écrivez « Néant ».",
    }),
    pourStatuts("statuts_valides", "validation du texte", "Texte validé par l'expert-comptable", "texte", {
      aide: "Empreinte du texte validé. Si le dossier change ensuite, les statuts redeviennent provisoires.",
    }),
    pourStatuts("signature_ville", "ville de signature", "Ville de signature", "texte"),
    pourStatuts("signature_date", "date de signature", "Date de signature", "date"),
    pourStatuts("signature_lieu", "où ils sont signés", "Où faites-vous signer les statuts ?", "choix", { choix: LIEUX_DE_SIGNATURE }),
    pourStatuts("signature_envoi", "envoi à la signature", "Texte envoyé à la signature", "texte", {
      aide: "Empreinte du texte envoyé, notée par l'équipe. Si le texte change ensuite, il est à renvoyer.",
    }),

    pourStatuts("accord_recu_de", "accord reçu hors de Légalgo", "Qui a donné son accord, et comment ?", "texte", {
      aide: "Par exemple : Mme Martin, du cabinet, par e-mail le 12 mars.",
    }),
    pourStatuts(CONFORMITE_STATUTS, "statuts signés conformes", "Statuts signés comparés au texte validé", "texte", {
      aide: "Le fichier signé que l'équipe a comparé au texte validé.",
    }),

    pourActe("annonce_support", "support de l'annonce", "Dans quel journal ou sur quel site l'annonce paraît-elle ?", "texte"),
    pourActe("annonce_parution", "date de parution", "Date de parution", "date"),
    pourActe("annonce_reference", "référence de l'annonce", "Référence de l'annonce", "texte", { aide: "Laissez vide s'il n'y en a pas." }),
    pourActe("representant_civilite", "civilité du représentant", "Civilité du représentant de la société présidente", "choix", { choix: Object.values(CIVILITES) }),
    pourActe("representant_naissance", "date de naissance du représentant", "Sa date de naissance", "date"),
    pourActe("representant_lieu", "lieu de naissance du représentant", "Sa ville de naissance", "texte", { aide: "Ajoutez le pays si ce n'est pas la France." }),
    pourActe("representant_nationalite", "nationalité du représentant", "Sa nationalité", "texte", { aide: "Au féminin, par exemple « française »." }),
    pourActe("representant_adresse", "adresse du représentant", "Son adresse personnelle", "adresse"),
    pourActe("representant_pere", "père du représentant", "Nom et prénoms de son père", "nom"),
    pourActe("representant_mere", "mère du représentant", "Nom de naissance et prénoms de sa mère", "nom"),
    pourActe("formaliste_nom", "qui dépose la formalité", "Qui dépose la formalité ?", "texte", {
      aide: "Le nom légal exact de la société ou de la personne qui reçoit le pouvoir.",
    }),
    pourActe("formaliste_adresse", "adresse de qui dépose", "Son adresse", "adresse"),
    ...["souscripteurs", "nomination", "non_condamnation", "procuration", "annonce_legale"].map((code) =>
      pourActe(codeValidation(code), `validation, ${code.replaceAll("_", " ")}`, "Texte validé par l'expert-comptable", "texte", {
        aide: "Empreinte du texte validé. Si le dossier change ensuite, le document redevient provisoire.",
      })
    ),
    ...["souscripteurs", "nomination", "non_condamnation", "procuration", "annonce_legale"].map((code) =>
      pourActe(codeEnvoi(code), `envoi, ${code.replaceAll("_", " ")}`, "Texte envoyé", "texte", {
        aide: "Empreinte du texte envoyé, notée par l'équipe. Si le texte change ensuite, il est à renvoyer.",
      })
    ),
    ...["souscripteurs", "nomination", "non_condamnation", "procuration"].map((code) =>
      pourActe(codeLieu(code), `lieu de signature, ${code.replaceAll("_", " ")}`, "Où le faites-vous signer ?", "choix", { choix: LIEUX_DE_SIGNATURE })
    ),
  ],
};

export const FORMALITES: readonly FormaliteDefinition[] = [CREATION_SASU];

export function formalite(code: string): FormaliteDefinition | undefined {
  return FORMALITES.find((f) => f.code === code);
}

export function formaliteLabel(code: string): string {
  return formalite(code)?.label ?? code;
}
