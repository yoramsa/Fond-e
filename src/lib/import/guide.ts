export type DocGuide = { title: string; why: string; read: string; example?: string; optional?: boolean };

/** Documents utiles pour une création de SASU, expliqués simplement. */
export const SASU_DOCS: DocGuide[] = [
  {
    title: "Pièce d'identité de l'associé",
    why: "Carte d'identité ou passeport en cours de validité.",
    read: "Nom, prénom, date et lieu de naissance, nationalité.",
    example: "/demo/exemples/piece-identite-scan.pdf",
  },
  {
    title: "Fiche client ou instructions du client",
    why: "Le document où le client décrit son projet.",
    read: "Nom de la société, activité, adresse personnelle, apport.",
    example: "/demo/exemples/fiche-client.pdf",
  },
  {
    title: "Justificatif du siège",
    why: "Contrat de domiciliation, bail ou justificatif de domicile si le siège est chez le dirigeant.",
    read: "Adresse du siège.",
    example: "/demo/exemples/contrat-domiciliation-photo.jpg",
  },
  {
    title: "Répartition du capital",
    why: "Tableau Excel ou document indiquant le capital.",
    read: "Montant du capital, nombre d'actions, valeur nominale.",
    example: "/demo/exemples/repartition-capital.xlsx",
  },
  {
    title: "Attestation de dépôt des fonds",
    why: "Remise par la banque une fois le capital déposé.",
    read: "Montant déposé.",
    example: "/demo/exemples/attestation-depot-capital.pdf",
    optional: true,
  },
];
