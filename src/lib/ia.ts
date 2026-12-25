import "server-only";

/**
 * L'aide d'une IA extérieure est FACULTATIVE ET DÉSACTIVÉE PAR DÉFAUT : la variable
 * `LEGALGO_IA` doit valoir « active » et une clé doit être fournie. Même alors, une
 * personne l'autorise document par document.
 */
export function iaActive(): boolean {
  return process.env.LEGALGO_IA === "active" && Boolean(process.env.ANTHROPIC_API_KEY);
}
