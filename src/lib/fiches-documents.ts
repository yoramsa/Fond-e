/** Ce que l'équipe doit savoir d'un document à déposer. Légalgo ne rédige que les statuts, et le dit. */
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
    texte: "Le client remet le projet de statuts à sa banque ou à un notaire et dépose l'argent. Il reçoit une attestation, à ajouter au dossier.",
    utilite: "Elle prouve que l'argent du capital est bien déposé, avant la signature des statuts.",
    qui: "La banque ou le notaire du client",
    etapes: [
      "Le client remet le projet de statuts à sa banque ou à un notaire.",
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
    texte: "Vous avez choisi de nommer le président dans un acte séparé. Légalgo ne le rédige pas encore : préparez-le, faites-le signer, puis ajoutez-le au dossier.",
    utilite: "Il désigne le président de la société, parce que les statuts ne le nomment pas.",
    qui: "Vous le préparez, l'associé le signe",
    etapes: ["Préparez l'acte : Légalgo ne le rédige pas encore.", "Faites-le relire par l'expert-comptable.", "Faites-le signer par l'associé."],
    verifier: ["Le nom de la société", "Le nom du président", "La date", "La signature"],
  },
  procuration: {
    raison: "Légalgo dépose la formalité pour le client",
    texte: "Le client doit donner son accord par écrit. Légalgo ne rédige pas encore ce document : préparez-le, faites-le signer, puis ajoutez-le au dossier.",
    utilite: "Elle vous autorise à déposer la formalité à la place du client.",
    qui: "Vous la préparez, le client la signe",
    etapes: ["Préparez la procuration : Légalgo ne la rédige pas encore.", "Faites-la signer par le client."],
    verifier: ["Le nom de la personne qui donne pouvoir", "Le nom de celle qui le reçoit", "La date", "La signature"],
  },
  annonce_legale: {
    raison: "Les statuts sont signés",
    texte: "Commandez l'annonce auprès d'un support d'annonces légales. Il remet une attestation de parution, à ajouter au dossier.",
    utilite: "Elle prouve que la création de la société a été annoncée publiquement.",
    qui: "Le support d'annonces légales",
    etapes: ["Commandez l'annonce auprès d'un support d'annonces légales.", "Il vous remet une attestation de parution."],
    verifier: ["Le nom de la société", "Le capital et l'adresse du siège", "Le nom du président", "La date de parution"],
  },
  kbis: {
    raison: "L'annonce est faite",
    texte: "Déposez la formalité vous-même sur le site de l'INPI : Légalgo n'y est pas relié. Quand le greffe l'accepte, il délivre l'extrait Kbis, à ajouter au dossier.",
    utilite: "Il prouve que la société existe. Il permet aussi de débloquer le capital.",
    qui: "Le greffe",
    etapes: ["Déposez la formalité vous-même sur le site de l'INPI : Légalgo n'y est pas relié.", "Attendez l'accord du greffe.", "Récupérez l'extrait Kbis."],
    verifier: ["Le nom de la société créée", "Le numéro SIREN", "Le capital et l'adresse du siège"],
  },
};
