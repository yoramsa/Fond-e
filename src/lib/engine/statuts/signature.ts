/** Où les statuts sont signés. Aucun prestataire n'est relié à Légalgo : l'équipe note ce qu'elle a fait. */
const PAPIER = "À la main, sur papier";
export const LIEUX_DE_SIGNATURE = ["Yousign", "Universign", "DocuSign", "Un autre prestataire", PAPIER] as const;

/**
 * Où en est l'envoi d'un document à signer, ou d'une annonce au journal. `a_renvoyer` : le texte a changé depuis.
 * `signee` : le document signé, ou l'attestation, est dans le dossier et a été accepté.
 */
export type Envoi = {
  etat: "a_envoyer" | "envoyee" | "a_renvoyer" | "signee";
  lieu: string | null;
  envoyeeLe: string | null;
};
export type Signature = Envoi & { ville: string; date: string };

/** Une signature électronique fige le texte : la ville et la date ne s'écrivent plus à la main. */
export const signaturePossible = (lieu: string, { ville, date }: Pick<Signature, "ville" | "date">) =>
  lieu === PAPIER || Boolean(ville && date);
