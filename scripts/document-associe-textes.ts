/** Ce que le registre des règles ne contient pas : décisions à prendre, parcours, limites. À relire quand le parcours change. */

/** Documents que l'organigramme nomme lui-même. */
export const DANS_ORGANIGRAMME: readonly string[] = [
  "lettre_mission", "projet_statuts", "depot_fonds", "statuts_signes", "procuration", "annonce_legale", "beneficiaires",
  "preuve_depot", "kbis", "justificatif_beneficiaires", "statuts_enregistres",
];

type Decision = { question: string; pourquoi: string; enAttendant: string; origine: string };
export const DECISIONS: readonly Decision[] = [
  {
    question: "La lettre de mission signée est-elle obligatoire dès l'ouverture, ou seulement avant le dépôt ?",
    pourquoi: "Votre organigramme la place à l'étape 1. Si elle bloque l'ouverture, Légalgo ne peut pas commencer à rédiger sans elle.",
    enAttendant: "Règle prévue : le cabinet la fournit signée, et l'étape 1 ne se termine pas sans elle. Le moment se change en un seul endroit du logiciel. Légalgo ne rédige pas cette lettre.",
    origine: "**Vos documents** pour la lettre.\n**Hypothèse** pour le moment.",
  },
  {
    question: "Le pouvoir donné à Légalgo est-il toujours nécessaire, ou seulement dans certains cas ?",
    pourquoi: "Votre organigramme le prévoit à l'étape 4 sans condition. Légalgo dépose elle-même la formalité.",
    enAttendant: "Règle prévue : le pouvoir est toujours demandé, et doit être signé avant le dépôt.",
    origine: "**Vos documents** : organigramme, étape 4.",
  },
  {
    question: "Si le siège est chez un tiers, faut-il une attestation d'hébergement et la pièce d'identité de l'hébergeant ?",
    pourquoi: "Le client peut répondre « Chez un tiers », mais aucun document particulier n'est alors demandé.",
    enAttendant: "Si le justificatif est au nom d'une autre personne, l'équipe est prévenue et décide au cas par cas.",
    origine: "**Hypothèse**",
  },
  {
    question: "Quelle ancienneté maximale accepter pour un justificatif de domicile ?",
    pourquoi: "Un justificatif trop ancien peut être refusé par le greffe.",
    enAttendant: "Trois mois. Un document plus ancien est signalé et doit être remplacé.",
    origine: "**Hypothèse**, d'après des guides pratiques.",
  },
  {
    question: "Quels documents manquent pour les cas particuliers : président étranger, activité réglementée, apport en biens, conjoint ?",
    pourquoi: "Ces cas changent les pièces à fournir, et parfois les statuts.",
    enAttendant: "Activité réglementée et apport en biens : l'équipe répond à une question, puis le document est demandé. Président étranger et conjoint : rien de particulier n'est demandé.",
    origine: "**Code** pour les deux premiers.\nAucune règle pour les deux autres.",
  },
  {
    question: "Qui obtient l'attestation de dépôt des fonds : le client, le cabinet ou Légalgo ?",
    pourquoi: "La demande et les relances doivent partir vers la bonne personne.",
    enAttendant: "Le client dépose l'argent à sa banque ou chez un notaire et transmet l'attestation.",
    origine: "**Vos documents** pour l'attestation.\n**Hypothèse** pour la personne.",
  },
  {
    question: "Faut-il suivre le justificatif des bénéficiaires effectifs et les statuts enregistrés jusqu'à la livraison ?",
    pourquoi: "Votre organigramme les cite à l'étape 7, avec le Kbis.",
    enAttendant: "Règle prévue : les statuts enregistrés sont toujours exigés pour clôturer. Pour les bénéficiaires effectifs, l'équipe dit si un justificatif est nécessaire.",
    origine: "**Vos documents** : organigramme, étape 7.",
  },
  {
    question: "Qui doit donner son accord sur les statuts : le cabinet, le client, ou les deux ?",
    pourquoi: "Votre organigramme parle du cabinet et du client à l'étape 3, sans dire si un seul accord suffit.",
    enAttendant: "Règle prévue : un seul accord suffit, du cabinet ou du client. Sans accord, rien ne part à la signature. Si une information change après l'accord, il en faut un nouveau.",
    origine: "**Vos documents** pour l'étape.\n**Hypothèse** pour le nombre d'accords.",
  },
  {
    question: "La situation matrimoniale de l'associé est-elle utile ?",
    pourquoi: "Légalgo la demande au client, mais aucun modèle ne s'en sert. Une question personnelle inutile doit être retirée.",
    enAttendant: "La question est posée.",
    origine: "**Hypothèse**",
  },
  {
    question: "Le délai de 48 heures pour répondre au greffe compte-t-il les week-ends et jours fériés ?",
    pourquoi: "C'est l'objectif interne inscrit dans votre organigramme.",
    enAttendant: "Règle prévue : 48 heures d'horloge à partir de la réception de la demande, sans exception.",
    origine: "**Vos documents** pour le délai.\n**Hypothèse** pour le calcul.",
  },
  {
    question: "Comment annoncer au cabinet les frais de tiers avant de les engager ?",
    pourquoi: "Votre offre dit que les frais d'annonce, de greffe et autres sont annoncés avant tout engagement. Le logiciel ne le prévoit pas.",
    enAttendant: "À faire à la main, en dehors de Légalgo.",
    origine: "**Vos documents** : offre commerciale.",
  },
];

type EtapeDecrite = { titre: string; qui: readonly (readonly [string, string])[]; commence: string; finit: string; faits: readonly string[]; dehors?: string };
export const PARCOURS: readonly EtapeDecrite[] = [
  {
    titre: "ouverture et collecte",
    qui: [
      ["Cabinet", "confie le dossier, dit si Légalgo peut contacter son client, fournit la lettre de mission signée"],
      ["Client", "fournit ses pièces et répond aux questions"],
      ["Légalgo", "réunit tout ce qui manque en une seule demande"],
    ],
    commence: "quand le cabinet crée le dossier.",
    finit: "quand la lettre de mission, les pièces et les réponses nécessaires sont reçues et acceptées.",
    faits: ["Si le cabinet refuse le contact direct, toutes les demandes passent par lui."],
  },
  {
    titre: "audit et rédaction",
    qui: [["Légalgo", "lit et contrôle les documents, tranche les contradictions, rédige le projet de statuts"]],
    commence: "quand l'étape 1 est complète.",
    finit: "quand le projet de statuts est relu par l'équipe et ajouté au dossier.",
    faits: ["Légalgo remplit les cases d'un modèle. Il n'invente aucune clause. Une information absente est demandée, jamais devinée."],
  },
  {
    titre: "validation des statuts et dépôt du capital",
    qui: [
      ["Cabinet ou client", "relit les statuts, donne son accord ou demande une modification"],
      ["Client", "ouvre le compte et dépose le capital"],
      ["Banque ou notaire", "remet l'attestation de dépôt"],
    ],
    commence: "quand le projet de statuts est prêt.",
    finit: "quand l'accord est donné sur le texte exact et que l'attestation de dépôt est acceptée.",
    faits: ["Légalgo prépare la liste des souscripteurs pour la banque.", "Une modification demandée crée une nouvelle version, à relire."],
    dehors: "l'ouverture du compte et le dépôt de l'argent.",
  },
  {
    titre: "finalisation et signatures",
    qui: [
      ["Légalgo", "prépare la version définitive datée et les autres documents, les envoie à signer, vérifie les versions signées"],
      ["Associé et président", "signent"],
    ],
    commence: "quand les statuts sont validés et le capital déposé.",
    finit: "quand chaque document signé est au dossier et vérifié.",
    faits: ["Documents : statuts, déclaration de non-condamnation et de filiation, pouvoir, et acte de nomination si les statuts ne nomment pas le président."],
    dehors: "la signature elle-même, sur papier ou chez un prestataire.",
  },
  {
    titre: "publicité et dépôt à l'INPI",
    qui: [
      ["Légalgo", "prépare l'annonce légale, la fait publier, réunit les pièces, dépose la formalité et déclare les bénéficiaires effectifs"],
      ["Journal", "remet l'attestation de parution"],
    ],
    commence: "quand les statuts sont signés.",
    finit: "quand l'attestation de parution et la preuve du dépôt sont au dossier.",
    faits: ["Prévu : la référence, la date et la preuve du dépôt sont gardées."],
    dehors: "la publication de l'annonce et le dépôt sur le Guichet unique. Légalgo n'y est pas relié.",
  },
  {
    titre: "instruction du greffe",
    qui: [
      ["Greffe", "accepte, demande une correction ou rejette"],
      ["Légalgo", "corrige et répond, avec un objectif de 48 heures"],
    ],
    commence: "quand la formalité est déposée.",
    finit: "quand le Kbis de la société est reçu et vérifié.",
    faits: ["Prévu : chaque demande du greffe est notée avec son motif, sa date limite et la réponse envoyée."],
  },
  {
    titre: "livraison et facturation",
    qui: [
      ["Légalgo", "remet les documents finaux au cabinet et le prévient"],
      ["Cabinet", "télécharge le dossier complet"],
    ],
    commence: "quand le Kbis est accepté.",
    finit: "quand tous les documents obligatoires sont remis. La clôture est impossible s'il en manque un.",
    faits: ["Documents : Kbis, statuts enregistrés, et justificatif des bénéficiaires effectifs s'il est nécessaire."],
    dehors: "la facturation. Elle n'empêche pas de clôturer le dossier.",
  },
];

export const CORRESPONDANCE: readonly string[] = [
  "Les sept étapes portent le même nom et suivent le même ordre que dans votre organigramme.",
  "Votre étape 6 parle de « rejet ou demande de pièces ». Le logiciel sépare les deux : une demande se corrige dans le même dépôt, un rejet demande un nouveau dépôt.",
  "Légalgo ajoute la déclaration de non-condamnation et la liste des souscripteurs, que l'organigramme ne cite pas. Le code de commerce et la banque les demandent.",
];

export const MANQUES_DES_MODELES: readonly string[] = [
  "Un apport en biens : les statuts sont alors à rédiger à part.",
  "Un associé unique qui est une société.",
  "Un président nommé sans limite de durée : le modèle exige un nombre d'années.",
  "Un capital qui n'est pas en euros entiers, ou divisé en une seule action.",
];

export const ECARTS: readonly (readonly [string, string])[] = [
  ["« Toute autre formalité » à 15 € HT", "Seule la création de SASU est prise en charge. Les autres formalités sont refusées à l'ouverture."],
  ["Dépôt des comptes annuels à 10 € HT", "Pas pris en charge par le logiciel."],
  ["Frais de tiers annoncés avant engagement", "Pas prévu dans le logiciel : à faire à la main (voir la décision 11)."],
  ["Interlocuteur dédié", "Prévu : chaque cabinet voit le nom de la personne qui le suit."],
  ["Abonnement et facturation", "Hors du logiciel."],
];
