/** Messages que l'équipe copie et envoie elle-même : aucun e-mail ne part de Légalgo. */
export const PREMIER = (lien: string) =>
  `Bonjour,\n\nPour avancer sur votre formalité, il nous manque quelques éléments. Vous pouvez répondre ici, sans créer de compte :\n${lien}\n\nCe lien est personnel, merci de ne pas le transmettre.`;
export const COMPLEMENT =
  "Bonjour,\n\nIl nous manque encore un complément pour votre formalité. Rouvrez le lien que nous vous avons déjà envoyé : la nouvelle demande y est affichée.";
export const RAPPEL =
  "Bonjour,\n\nIl nous manque encore des éléments pour avancer sur votre formalité. Rouvrez le lien que nous vous avons déjà envoyé : tout ce qu'il reste à fournir y est affiché.";
export const RAPPEL_CABINET = (dossier: string) =>
  `Bonjour,\n\nPour avancer sur le dossier ${dossier}, quelques éléments vous attendent dans votre espace Légalgo, à la rubrique « Accueil ».`;
