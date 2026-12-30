import "server-only";
import { createHmac } from "node:crypto";

/**
 * La base n'accepte certaines opérations que signées par ce serveur : résultat d'une lecture,
 * résumé d'un dossier, portail du client. Ni une session, ni un lien client n'y suffisent seuls.
 */
type Operation =
  | "reserver"
  | "terminer"
  | "reprendre_texte"
  | "garder_texte"
  | "suivi"
  | "garder_version"
  | "cloturer"
  | "demander_mot_de_passe"
  | "portail_ouvrir"
  | "portail_visite"
  | "portail_repondre"
  | "portail_autoriser_depot"
  | "portail_deposer"
  | "portail_document"
  | "portail_demander_code"
  | "portail_verifier_code";

/** `utilisateur` : null pour le client, qui n'a pas de compte. */
export function signerOrdre(
  operation: Operation,
  utilisateur: string | null,
  contenu: Record<string, unknown>
): { p_ordre: string; p_signature: string } {
  const cle = process.env.LEGALGO_SIGNATURE;
  if (!cle) throw new Error("Variable d'environnement manquante : LEGALGO_SIGNATURE");
  const p_ordre = JSON.stringify({ ...contenu, operation, utilisateur, emis_le: Math.floor(Date.now() / 1000) });
  return { p_ordre, p_signature: createHmac("sha256", cle).update(p_ordre).digest("hex") };
}
