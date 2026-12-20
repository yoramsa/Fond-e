export const nameOf = (n: string | null | undefined) => (!n || n === "Nouveau dossier" ? "Société en cours d'identification" : n);
export const formalite = (forme: string | null | undefined) => (forme ? `Création ${forme}` : "Création");
export const kindLabel = (k: string) =>
  ({ identite: "Pièce d'identité", fiche_client: "Fiche client", instructions_client: "Instructions du client", contrat_domiciliation: "Contrat de domiciliation", justificatif_domicile: "Justificatif de domicile", document_bancaire: "Document bancaire", statuts: "Statuts", attestation_depot_capital: "Attestation de dépôt des fonds", tableau_capital: "Répartition du capital", projet_statuts: "Projet de statuts", a_classer: "Type à préciser", justificatif_siege: "Justificatif du siège" })[k] ??
  (k.startsWith("identite") ? "Pièce d'identité" : k);
export const isInlineViewable = (name: string | null | undefined, ct?: string | null) => /\.(pdf|jpe?g|png)$/i.test(name ?? "") || /pdf|jpeg|png/.test(ct ?? "");
