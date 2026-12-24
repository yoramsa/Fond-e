/**
 * État réel d'un dossier, dérivé des faits enregistrés (aucune étape ou
 * tâche prédéfinie). Phase 1 ne fait ni analyse documentaire ni signature :
 * l'état se limite donc à ce qui est vérifiable aujourd'hui. De nouveaux
 * états s'ajouteront au fur et à mesure que de vraies capacités (analyse,
 * demande de pièce, signature) seront construites — jamais en simulant un
 * déroulé à l'avance.
 */
export type DossierStateCode = "nouveau" | "documents_recus";

export type DossierState = {
  code: DossierStateCode;
  label: string;
  description: string;
};

export function deriveDossierState(documentCount: number): DossierState {
  if (documentCount > 0) {
    return {
      code: "documents_recus",
      label: "Documents reçus",
      description:
        documentCount === 1
          ? "1 document enregistré. Son analyse n'est pas encore disponible."
          : `${documentCount} documents enregistrés. Leur analyse n'est pas encore disponible.`,
    };
  }

  return {
    code: "nouveau",
    label: "Nouveau dossier",
    description: "Aucun document déposé pour l'instant.",
  };
}
