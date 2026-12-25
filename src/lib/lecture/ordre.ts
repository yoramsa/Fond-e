import "server-only";
import { createHmac } from "node:crypto";

/**
 * Le résultat d'une lecture est la seule information du journal que la base ne peut pas
 * constater elle-même. Elle ne l'accepte que signé par ce serveur : une session de cabinet
 * ne suffit pas à déclarer qu'un document a été lu, ni ce qui y a été trouvé.
 */
export function signerOrdre(
  operation: "reserver" | "terminer",
  utilisateur: string,
  contenu: Record<string, unknown>
): { p_ordre: string; p_signature: string } {
  const cle = process.env.LEGALGO_SIGNATURE;
  if (!cle) throw new Error("Variable d'environnement manquante : LEGALGO_SIGNATURE");
  const p_ordre = JSON.stringify({ ...contenu, operation, utilisateur, emis_le: Math.floor(Date.now() / 1000) });
  return { p_ordre, p_signature: createHmac("sha256", cle).update(p_ordre).digest("hex") };
}
