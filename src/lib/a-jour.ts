import "server-only";
import { refresh } from "next/cache";

/** Réussite d'une action dont la page actuelle montre l'effet : elle revient à jour dans la même réponse. */
export function reussirAJour(): { success: true; aJour: true } {
  refresh();
  return { success: true, aJour: true };
}
