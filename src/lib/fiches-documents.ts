/** Ce que l'équipe doit savoir d'un document à déposer. Les documents que Légalgo prépare sont dans `engine/statuts/actes.ts`. */
type Fiche = {
  /** Pourquoi il est attendu maintenant. */
  raison: string;
  /** En deux phrases, sur la vue d'ensemble. */
  texte: string;
  utilite: string;
  qui: string;
  etapes: readonly string[];
  verifier: readonly string[];
};

export const FICHES: Record<string, Fiche> = {
  depot_fonds: {
    raison: "Le client dépose son capital",
    texte: "Le client remet le projet de statuts et la liste des souscripteurs à sa banque ou à un notaire, et dépose l'argent. Il reçoit une attestation, à ajouter au dossier.",
    utilite: "Elle prouve que l'argent du capital est bien déposé, avant la signature des statuts.",
    qui: "La banque ou le notaire du client",
    etapes: [
      "Le client remet le projet de statuts et la liste des souscripteurs à sa banque ou à un notaire.",
      "Il dépose l'argent du capital.",
      "Il reçoit l'attestation et vous la transmet.",
    ],
    verifier: ["Le nom de la société", "Le montant déposé", "Le nom de la banque ou du notaire", "La date"],
  },
  statuts_signes: {
    raison: "Le texte est validé",
    texte: "Quand les statuts sont signés, ajoutez le fichier au dossier.",
    utilite: "Ils créent la société. Le reste de la formalité s'appuie sur eux.",
    qui: "L'associé, qui les signe",
    etapes: [
      "Téléchargez la version à signer depuis la page des statuts.",
      "Faites-la signer chez le prestataire, ou sur papier.",
      "Récupérez le fichier signé, pas le fichier Word de départ.",
    ],
    verifier: ["Le texte est bien celui qui a été validé", "La signature est présente", "La ville et la date sont remplies"],
  },
  nomination: {
    raison: "Les statuts ne nomment pas le président",
    texte: "Vous avez choisi de nommer le président dans un acte séparé. Légalgo le prépare avec le dossier. Vous le relisez, puis vous le faites signer.",
    utilite: "Il désigne le président de la société, parce que les statuts ne le nomment pas.",
    qui: "Légalgo le prépare, l'associé et le président le signent",
    etapes: ["Préparez l'acte avec Légalgo et relisez-le.", "Faites-le signer par l'associé et par le président.", "Déposez ici le fichier signé."],
    verifier: ["Le nom de la société", "Le nom du président", "La date", "Les signatures"],
  },
  non_condamnation: {
    raison: "Le greffe la demande avec les statuts",
    texte: "Le président déclare sur l'honneur qu'il a le droit de diriger une société, et donne le nom de ses parents. Légalgo prépare le texte, il le signe.",
    utilite: "Elle prouve au greffe que le président a le droit de diriger une société.",
    qui: "Légalgo la prépare, le président la signe",
    etapes: [
      "Préparez la déclaration avec Légalgo et relisez-la.",
      "Faites-la signer par le président. Si c'est une société, par la personne qui la représente.",
      "Déposez ici le fichier signé.",
    ],
    verifier: ["Le nom de la personne qui signe", "Les noms de ses parents", "La date", "La signature"],
  },
  souscripteurs: {
    raison: "La banque la demande avant le dépôt du capital",
    texte: "Elle dit qui apporte l'argent du capital, et combien. Légalgo la prépare avec le dossier. Le client la remet à sa banque avec le projet de statuts.",
    utilite: "Elle dit à la banque qui apporte l'argent du capital, et combien.",
    qui: "Légalgo la prépare, l'associé la signe",
    etapes: ["Préparez la liste avec Légalgo et relisez-la.", "Faites-la signer par l'associé.", "Déposez-la ici, et remettez-la au client pour sa banque."],
    verifier: ["Le nom de l'associé", "Le nombre d'actions", "La somme versée"],
  },
  procuration: {
    raison: "Légalgo dépose la formalité pour le client",
    texte: "Le client doit donner son accord par écrit. Légalgo prépare le document avec le dossier. Vous le relisez, puis vous le faites signer.",
    utilite: "Elle vous autorise à déposer la formalité à la place du client.",
    qui: "Légalgo la prépare, le client la signe",
    etapes: ["Préparez la procuration avec Légalgo et relisez-la.", "Faites-la signer par le client.", "Déposez ici le fichier signé."],
    verifier: ["Le nom de la personne qui donne pouvoir", "Le nom de celle qui le reçoit", "La date", "La signature"],
  },
  annonce_legale: {
    raison: "Les statuts sont signés",
    texte: "Légalgo prépare le texte de l'annonce. Vous l'envoyez à un support d'annonces légales, qui remet une attestation de parution à ajouter au dossier.",
    utilite: "Elle prouve que la création de la société a été annoncée publiquement.",
    qui: "Le support d'annonces légales",
    etapes: [
      "Préparez le texte de l'annonce avec Légalgo et relisez-le.",
      "Envoyez-le à un support d'annonces légales : Légalgo n'y est pas relié.",
      "Il vous remet une attestation de parution. Déposez-la ici.",
    ],
    verifier: ["Le nom de la société", "Le capital et l'adresse du siège", "Le nom du président", "La date de parution"],
  },
  lettre_mission: {
    raison: "Elle ouvre le dossier",
    texte: "Le cabinet la fait signer à son client et la dépose. Légalgo vérifie qu'elle est signée et la conserve.",
    utilite: "Elle prouve que le client a confié sa formalité à son cabinet. Légalgo ne la rédige pas.",
    qui: "Le cabinet",
    etapes: [],
    verifier: ["Le nom du cabinet et celui du client", "La mission décrite", "La signature"],
  },
  preuve_depot: {
    raison: "La formalité est déposée",
    texte: "Le Guichet unique remet un récépissé au moment du dépôt. Ajoutez-le au dossier.",
    utilite: "Elle prouve que la formalité a été déposée, et à quelle date.",
    qui: "Le Guichet unique de l'INPI",
    etapes: ["Déposez la formalité vous-même sur le Guichet unique : Légalgo n'y est pas relié.", "Téléchargez le récépissé.", "Ajoutez-le ici, puis notez la référence du dépôt."],
    verifier: ["Le nom de la société", "La référence du dépôt", "La date"],
  },
  statuts_enregistres: {
    raison: "La société est immatriculée",
    texte: "Récupérez les statuts tels que le greffe les a enregistrés, puis ajoutez-les au dossier.",
    utilite: "Ils sont remis au cabinet avec le Kbis.",
    qui: "Le greffe",
    etapes: ["Téléchargez les statuts enregistrés par le greffe.", "Ajoutez-les ici."],
    verifier: ["Le nom de la société", "La marque d'enregistrement du greffe"],
  },
  justificatif_beneficiaires: {
    raison: "Vous avez répondu qu'il est nécessaire",
    texte: "Récupérez le document du greffe sur les bénéficiaires effectifs, puis ajoutez-le au dossier.",
    utilite: "Il est remis au cabinet avec le Kbis.",
    qui: "Le greffe",
    etapes: ["Téléchargez le document auprès du greffe.", "Ajoutez-le ici."],
    verifier: ["Le nom de la société", "Le nom des bénéficiaires"],
  },
  kbis: {
    raison: "Le greffe a accepté le dossier",
    texte: "Récupérez l'extrait Kbis délivré par le greffe, puis ajoutez-le au dossier.",
    utilite: "Il prouve que la société existe. Il permet aussi de débloquer le capital.",
    qui: "Le greffe",
    etapes: ["Attendez l'accord du greffe.", "Téléchargez l'extrait Kbis.", "Ajoutez-le ici."],
    verifier: ["Le nom de la société créée", "Le numéro SIREN", "Le capital et l'adresse du siège"],
  },
};
